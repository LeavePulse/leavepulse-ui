import { computed, effectScope, ref, shallowRef, watch, type ComputedRef, type Ref } from "vue"
import { clamp } from "./clamp"
import { usePersisted } from "./usePersisted"
import { createPlayhead } from "./videoPlayhead"
import { createHtmlEngine, type PlayerEngine, type PlayerEngineFactory, type PlayerErrorCause, type PlayerSource } from "./playerEngine"
import {
  addTracks,
  createQueue,
  EMPTY_QUEUE,
  moveEntry,
  removeEntry,
  restart,
  setShuffle as shuffled,
  stepFrom,
  type PlayerTrack,
  type QueueEntry,
  type QueueState,
  type RepeatMode,
} from "./playerQueue"

/*
 * Music for the whole app: one queue, one sound, any number of components
 * showing it.
 *
 *   const player = useAudioPlayer()
 *   player.play(album.tracks, 3)
 *   <LpPlayerBar />
 *
 * - Every caller gets the same player, so a page, a row and the bar at the
 *   bottom agree without passing anything down. `createAudioPlayer` makes a
 *   separate one (a preview beside the main player, a test).
 * - The sound is an engine's (playerEngine.ts); the browser's <audio> unless
 *   the app brings its own.
 * - Headphone buttons, media keys and the lock screen work through Media
 *   Session, and a player started in one tab pauses the others.
 * - A track that will not play is passed over with a note in `skipped`; a
 *   queue where nothing plays stops instead of racing round. With the network
 *   gone it waits on the same track and goes on when the network is back.
 * - Nothing here touches the browser until the first play, so a server can
 *   render a page that uses it.
 */

/**
 * - `idle`: nothing chosen. - `loading`: wants to play, no sound yet.
 * - `blocked`: the browser wants a press before sound may start.
 * - `offline`: waiting for the network. - `error`: this track does not play.
 */
export type PlayerStatus = "idle" | "loading" | "playing" | "paused" | "blocked" | "offline" | "error"

export interface AudioPlayerOptions {
  /** What makes the sound. The browser's <audio> by default. */
  engine?: PlayerEngineFactory
  /** The address of a track when it is needed: a signed link that expires, a file looked up by id. */
  resolve?: (track: PlayerTrack) => string | Promise<string>
  /** Keep volume, speed, shuffle and repeat between visits (default true), under this name when it is a string. */
  remember?: boolean | string
  /** Starting here pauses players in the app's other tabs (default true). */
  exclusive?: boolean
  /** Headphone buttons, media keys and the lock screen (default true). An engine that drives them itself turns this off. */
  mediaSession?: boolean
  /** "Previous" further in than this many seconds starts the track over (default 3). */
  rewindAfter?: number
}

interface Settings {
  volume: number
  muted: boolean
  rate: number
  repeat: RepeatMode
  shuffle: boolean
}

const DEFAULTS: Settings = { volume: 1, muted: false, rate: 1, repeat: "off", shuffle: false }
const isSettings = (value: unknown): value is Settings => {
  const v = value as Settings | null
  return !!v && typeof v.volume === "number" && v.volume >= 0 && v.volume <= 1 && typeof v.muted === "boolean" && typeof v.rate === "number" && v.rate > 0 && ["off", "all", "one"].includes(v.repeat) && typeof v.shuffle === "boolean"
}

export interface AudioPlayer {
  /** The queue in the order it plays, played tracks included. */
  readonly entries: ComputedRef<readonly QueueEntry[]>
  readonly index: ComputedRef<number>
  readonly entry: ComputedRef<QueueEntry | null>
  readonly track: ComputedRef<PlayerTrack | null>
  readonly status: ComputedRef<PlayerStatus>
  /** The person wants it to play, sound or not yet: what the play button shows. */
  readonly wantsPlay: Readonly<Ref<boolean>>
  /** Seconds, as last reported (a few times a second); `position()` is the exact place now. */
  readonly time: Readonly<Ref<number>>
  /** Seconds; 0 while unknown and for a stream. */
  readonly duration: ComputedRef<number>
  readonly live: ComputedRef<boolean>
  /** Seconds loaded ahead. */
  readonly buffered: Readonly<Ref<number>>
  readonly error: Readonly<Ref<PlayerErrorCause | null>>
  /** The last track passed over because it does not play. */
  readonly skipped: Readonly<Ref<PlayerTrack | null>>
  readonly hasNext: ComputedRef<boolean>
  readonly hasPrevious: ComputedRef<boolean>
  readonly volume: ComputedRef<number>
  readonly muted: ComputedRef<boolean>
  readonly rate: ComputedRef<number>
  readonly repeat: ComputedRef<RepeatMode>
  readonly shuffle: ComputedRef<boolean>
  position(): number
  /** Without arguments goes on playing; with tracks replaces the queue and starts at `start`. */
  play(tracks?: PlayerTrack | readonly PlayerTrack[], start?: number): void
  /** The same, silently: the queue is ready and waits for a press. */
  load(tracks: readonly PlayerTrack[], start?: number, at?: number): void
  pause(): void
  toggle(): void
  next(): void
  previous(): void
  /** Plays an entry of the queue. */
  jump(key: string): void
  seek(seconds: number): void
  seekBy(seconds: number): void
  /** Loads the current track again after an error. */
  retry(): void
  add(tracks: PlayerTrack | readonly PlayerTrack[], place?: "next" | "end"): void
  remove(key: string): void
  move(key: string, to: number): void
  /** Empties the queue and stops. */
  clear(): void
  setVolume(volume: number): void
  setMuted(muted: boolean): void
  setRate(rate: number): void
  setRepeat(mode: RepeatMode): void
  setShuffle(on: boolean): void
  destroy(): void
}

const asList = (tracks: PlayerTrack | readonly PlayerTrack[]): readonly PlayerTrack[] =>
  Array.isArray(tracks) ? (tracks as readonly PlayerTrack[]) : [tracks as PlayerTrack]

export function createAudioPlayer(options: AudioPlayerOptions = {}): AudioPlayer {
  // Detached: the player outlives the component that happened to ask for it first.
  const scope = effectScope(true)
  return scope.run(() => build(options, () => scope.stop()))!
}

function build(options: AudioPlayerOptions, stopScope: () => void): AudioPlayer {
  const remember = options.remember ?? true
  const settings = usePersisted<Settings>(remember && `lp-player:${remember === true ? "sound" : remember}`, DEFAULTS, { validate: isSettings })

  const queue = shallowRef<QueueState>({ ...EMPTY_QUEUE, shuffle: settings.value.shuffle })
  const entry = computed(() => queue.value.entries[queue.value.index] ?? null)
  const track = computed(() => entry.value?.track ?? null)

  const wantsPlay = ref(false)
  const sounding = ref(false)
  const blocked = ref(false)
  const offline = ref(false)
  const error = ref<PlayerErrorCause | null>(null)
  const skipped = shallowRef<PlayerTrack | null>(null)
  const time = ref(0)
  const known = ref(0)
  const buffered = ref(0)

  const live = computed(() => !!track.value?.live || known.value === Infinity)
  const duration = computed(() => (live.value ? 0 : known.value || track.value?.duration || 0))
  const status = computed<PlayerStatus>(() => {
    if (!entry.value) return "idle"
    if (offline.value) return "offline"
    if (error.value) return "error"
    if (blocked.value) return "blocked"
    if (!wantsPlay.value) return "paused"
    return sounding.value ? "playing" : "loading"
  })

  /* The place between two reports runs on the clock, as the video player's does. */
  const playhead = createPlayhead()
  let shown = 0
  function position(): number {
    if (status.value !== "playing") return time.value
    shown = playhead.smooth(time.value, performance.now(), settings.value.rate, duration.value, shown)
    return shown
  }
  function place(seconds: number) {
    time.value = shown = seconds
    playhead.resume()
  }

  let engine: PlayerEngine | null = null
  /** Entry the engine holds; a late answer about another one is dropped. */
  let held = ""
  let failures = 0
  let channel: BroadcastChannel | null = null
  const tab = Math.random().toString(36).slice(2)

  function wake(): PlayerEngine {
    if (engine) return engine
    engine = (options.engine ?? createHtmlEngine)({
      playing() {
        sounding.value = true
        blocked.value = false
        offline.value = false
        error.value = null
        failures = 0
        playhead.resume()
        prepareNext()
      },
      paused() {
        sounding.value = false
        // Not asked for: a call came in, the output went away.
        wantsPlay.value = false
      },
      waiting: () => void (sounding.value = false),
      time: (seconds) => void (time.value = seconds),
      duration: (seconds) => void (known.value = seconds),
      buffered: (seconds) => void (buffered.value = seconds),
      ended: onEnded,
      blocked() {
        sounding.value = false
        blocked.value = true
      },
      error: onError,
    })
    engine.setVolume(settings.value.muted ? 0 : settings.value.volume)
    engine.setRate?.(settings.value.rate)
    window.addEventListener("online", onOnline)
    if ((options.exclusive ?? true) && typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("lp-player")
      channel.onmessage = (event: MessageEvent<string>) => event.data !== tab && wantsPlay.value && pause()
    }
    connectSession()
    return engine
  }

  /** The track's address, or null when there is none. */
  async function sourceOf(wanted: PlayerTrack): Promise<PlayerSource | null> {
    const src = options.resolve ? await options.resolve(wanted) : wanted.src
    return src || options.engine ? { track: wanted, src: src ?? "" } : null
  }

  /* `at` is where in the track to start; `play` whether to make sound. */
  function take(play: boolean, at = 0) {
    const current = entry.value
    wantsPlay.value = play && !!current
    sounding.value = false
    blocked.value = false
    error.value = null
    offline.value = false
    known.value = 0
    buffered.value = 0
    place(at)
    held = current?.key ?? ""
    if (!current) return engine?.unload()
    const mine = wake()
    const load = (source: PlayerSource | null) => {
      if (held !== current.key || engine !== mine) return
      if (source) mine.load(source, { play: wantsPlay.value, at: time.value })
      else onError("load")
    }
    // A plain address is taken in the same tick: iOS only allows sound inside the press itself.
    if (!options.resolve && current.track.src) load({ track: current.track, src: current.track.src })
    else void sourceOf(current.track).then(load, () => load(null))
  }

  function prepareNext() {
    if (!engine?.prepare) return
    const at = settings.value.repeat === "one" ? -1 : stepFrom(queue.value, 1, settings.value.repeat === "all" && !queue.value.shuffle)
    const next = queue.value.entries[at]
    if (!next || next.track.live || at === queue.value.index) return engine.prepare(null)
    void sourceOf(next.track).then((source) => source && engine?.prepare?.(source), () => {})
  }

  function goTo(at: number, play = true, seconds = 0) {
    queue.value = { ...queue.value, index: at }
    take(play, seconds)
  }

  function onEnded() {
    if (settings.value.repeat === "one") {
      place(0)
      engine?.seek(0)
      engine?.play()
      return
    }
    advance(true)
  }

  /* `auto`: the track ended or failed. Past the end it rests on the first track. */
  function advance(auto: boolean) {
    const at = stepFrom(queue.value, 1, false)
    if (at >= 0) return goTo(at)
    if (settings.value.repeat !== "off") {
      queue.value = restart(queue.value)
      return take(true)
    }
    if (auto) goTo(0, false)
  }

  function onError(cause: PlayerErrorCause) {
    sounding.value = false
    if (cause === "load" && typeof navigator !== "undefined" && navigator.onLine === false) {
      offline.value = true
      return
    }
    error.value = cause
    failures += 1
    const more = stepFrom(queue.value, 1, settings.value.repeat === "all")
    // One full round of failures is enough: the fault is not the tracks'.
    if (!wantsPlay.value || more < 0 || more === queue.value.index || failures >= queue.value.entries.length) {
      wantsPlay.value = false
      return
    }
    skipped.value = track.value
    goTo(more)
  }
  function onOnline() {
    if (offline.value) take(wantsPlay.value, time.value)
  }

  function play(tracks?: PlayerTrack | readonly PlayerTrack[], start = 0) {
    if (tracks) {
      const list = asList(tracks)
      failures = 0
      queue.value = createQueue(list, start, settings.value.shuffle)
      if (track.value?.unavailable) {
        const at = stepFrom(queue.value, 1, true)
        if (at >= 0) queue.value = { ...queue.value, index: at }
      }
      take(true)
    } else if (entry.value) {
      if (error.value || held !== entry.value.key) return retry()
      wantsPlay.value = true
      blocked.value = false
      wake().play()
    } else if (queue.value.entries.length) goTo(0)
    if (wantsPlay.value) channel?.postMessage(tab)
  }
  function load(tracks: readonly PlayerTrack[], start = 0, at = 0) {
    queue.value = createQueue(tracks, start, settings.value.shuffle)
    take(false, at)
  }
  function pause() {
    const at = position()
    wantsPlay.value = false
    sounding.value = false
    time.value = shown = at
    engine?.pause()
  }
  function retry() {
    failures = 0
    take(true, time.value)
  }
  function seek(seconds: number) {
    if (live.value || !entry.value) return
    const to = clamp(seconds, 0, duration.value || seconds)
    place(to)
    engine?.seek(to)
  }

  function jump(key: string) {
    const at = queue.value.entries.findIndex((item) => item.key === key)
    if (at < 0) return
    failures = 0
    goTo(at)
    channel?.postMessage(tab)
  }
  function previous() {
    if (position() > (options.rewindAfter ?? 3)) return seek(0)
    const at = stepFrom(queue.value, -1, settings.value.repeat === "all")
    if (at >= 0) goTo(at, wantsPlay.value)
    else seek(0)
  }
  function next() {
    const at = stepFrom(queue.value, 1, false)
    if (at >= 0) goTo(at, wantsPlay.value)
    else if (settings.value.repeat !== "off") advance(false)
  }

  function remove(key: string) {
    const current = entry.value?.key === key
    queue.value = removeEntry(queue.value, key)
    if (current) take(wantsPlay.value)
    else prepareNext()
  }
  function setQueue(state: QueueState) {
    queue.value = state
    if (sounding.value) prepareNext()
  }

  function setVolume(volume: number) {
    settings.value = { ...settings.value, volume: clamp(volume, 0, 1), muted: false }
  }
  watch(
    () => (settings.value.muted ? 0 : settings.value.volume),
    (volume) => engine?.setVolume(volume),
    { flush: "sync" },
  )

  /* Media Session: what the system shows and the buttons it has. */
  let endSession = () => {}
  function connectSession() {
    if (options.mediaSession === false || !("mediaSession" in navigator)) return
    const session = navigator.mediaSession
    const actions: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => play()],
      ["pause", pause],
      ["stop", pause],
      ["nexttrack", next],
      ["previoustrack", previous],
      ["seekto", (d) => d.seekTime !== undefined && seek(d.seekTime)],
      ["seekbackward", (d) => seek(position() - (d.seekOffset ?? 10))],
      ["seekforward", (d) => seek(position() + (d.seekOffset ?? 10))],
    ]
    for (const [name, run] of actions) {
      // An engine that does not know an action throws on it.
      try {
        session.setActionHandler(name, run)
      } catch {
        continue
      }
    }
    const stopMeta = watch(
      track,
      (now) => {
        session.metadata = now
          ? new MediaMetadata({ title: now.title, artist: now.artist ?? "", album: now.album ?? "", artwork: now.cover ? [{ src: new URL(now.cover, document.baseURI).href }] : [] })
          : null
      },
      { immediate: true },
    )
    const stopState = watch(
      [status, duration, () => settings.value.rate, () => Math.abs(time.value - shown) > 1],
      () => {
        session.playbackState = status.value === "idle" ? "none" : wantsPlay.value ? "playing" : "paused"
        try {
          if (duration.value) session.setPositionState({ duration: duration.value, playbackRate: settings.value.rate, position: Math.min(position(), duration.value) })
          else session.setPositionState()
        } catch {
          return
        }
      },
      { immediate: true },
    )
    endSession = () => {
      stopMeta()
      stopState()
      session.metadata = null
      for (const [name] of actions) {
        try {
          session.setActionHandler(name, null)
        } catch {
          continue
        }
      }
    }
  }

  return {
    entries: computed(() => queue.value.entries),
    index: computed(() => queue.value.index),
    entry,
    track,
    status,
    wantsPlay,
    time,
    duration,
    live,
    buffered,
    error,
    skipped,
    hasNext: computed(() => stepFrom(queue.value, 1, settings.value.repeat !== "off") >= 0),
    hasPrevious: computed(() => !!entry.value),
    volume: computed(() => settings.value.volume),
    muted: computed(() => settings.value.muted),
    rate: computed(() => settings.value.rate),
    repeat: computed(() => settings.value.repeat),
    shuffle: computed(() => queue.value.shuffle),
    position,
    play,
    load,
    pause,
    toggle: () => (wantsPlay.value && !blocked.value ? pause() : play()),
    next,
    previous,
    jump,
    seek,
    seekBy: (seconds) => seek(position() + seconds),
    retry,
    add(tracks, where = "end") {
      const empty = !entry.value
      setQueue(addTracks(queue.value, asList(tracks), where))
      if (empty) goTo(0, false)
    },
    remove,
    move: (key, to) => setQueue(moveEntry(queue.value, key, to)),
    clear() {
      queue.value = { ...EMPTY_QUEUE, shuffle: settings.value.shuffle }
      take(false)
    },
    setVolume,
    setMuted: (muted) => void (settings.value = { ...settings.value, muted }),
    setRate(rate) {
      settings.value = { ...settings.value, rate }
      engine?.setRate?.(rate)
    },
    setRepeat(repeat) {
      settings.value = { ...settings.value, repeat }
      if (sounding.value) prepareNext()
    },
    setShuffle(shuffle) {
      settings.value = { ...settings.value, shuffle }
      setQueue(shuffled(queue.value, shuffle))
    },
    destroy() {
      endSession()
      if (typeof window !== "undefined") window.removeEventListener("online", onOnline)
      channel?.close()
      engine?.destroy()
      engine = null
      stopScope()
    },
  }
}

let shared: AudioPlayer | null = null

/**
 * The app's player. The first call with options sets it up (its engine, how
 * addresses are found); calls after it, with or without options, get the same one.
 */
export function useAudioPlayer(options?: AudioPlayerOptions): AudioPlayer {
  shared ??= createAudioPlayer(options)
  return shared
}
