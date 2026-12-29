import { computed, effectScope, getCurrentInstance, markRaw, onMounted, ref, shallowRef, watch, type ComputedRef, type EffectScope, type Raw, type Ref } from "vue"
import { clamp } from "./clamp"
import { claimMediaSession, type MediaSessionClaim } from "./mediaSession"
import type { MediaInput } from "./mediaInput"
import { sharedSound } from "./playerSound"
import type { KitStorage } from "./useLpConfig"
import { sharedPersisted } from "./sharedPersisted"
import { usePersisted } from "./usePersisted"
import { createPlayhead } from "./videoPlayhead"
import { createHtmlEngine, type PlayerEngine, type PlayerEngineFactory, type PlayerErrorCause, type PlayerSource } from "./playerEngine"
import {
  addTracks,
  chapterAt,
  createQueue,
  EMPTY_QUEUE,
  isSavedQueue,
  moveEntry,
  removeEntry, restoreEntries,
  restart,
  restoreQueue,
  saveQueue,
  setShuffle as shuffled,
  stepFrom,
  type PlayerChapter,
  type PlayerTrack,
  type QueueEntry,
  type QueueState,
  type RepeatMode,
  type SavedQueue,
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
  /** What a track plays, when it is needed: a signed link that expires, a file kept on the device, a way to open HLS (`MediaOpener`). */
  resolve?: (track: PlayerTrack) => MediaInput | Promise<MediaInput>
  /**
   * Keep volume, speed, shuffle and repeat between visits (default true), under
   * this name when it is a string. Players of one name on a page share the
   * volume, mute and speed as they change; shuffle and repeat are each one's own.
   */
  remember?: boolean | string
  /**
   * Where volume, speed, the queue and the places are kept, instead of the
   * kit's storage: needed for a player made outside a component, which cannot
   * see `lpConfig({ storage })`.
   */
  storage?: KitStorage
  /**
   * Keep the queue and the place in it between visits, under this name when it
   * is a string (default false). It comes back paused. With `resolve` the
   * addresses are asked for again, so signed links may expire meanwhile.
   */
  rememberQueue?: boolean | string
  /**
   * `"none"` asks for nothing until play is pressed, neither the file nor its
   * address from `resolve`, and never for the next track ahead: a page of many
   * recordings. The length shown until then is the track's own `duration`.
   */
  preload?: "auto" | "none"
  /** Starting here pauses players in the app's other tabs (default true). A name keeps it among the players of that name. */
  exclusive?: boolean | string
  /**
   * Headphone buttons, media keys and the lock screen (default true). Of several
   * players on a page they go to the one that started last. An engine that
   * drives them itself turns this off.
   */
  mediaSession?: boolean
  /** "Previous" further in than this many seconds starts the track over (default 3). */
  rewindAfter?: number
  /** One step for the "back" and "forward" buttons, J and L, and the lock screen, in seconds (default 15). */
  skipSeconds?: number
  /** How long what was taken out of the queue can be put back, in seconds (default 8; 0 is never). */
  undoSeconds?: number
  /**
   * Go on from where a recording was left, each from its own place: a podcast,
   * a book, a set. True for all of them, a number for those at least so many
   * seconds long, or your own rule (default false). One heard to the end starts
   * over. A place asked for (`load(tracks, start, at)`, `rememberQueue`) wins.
   */
  resume?: boolean | number | ((track: PlayerTrack) => boolean)
  /** Where those places are kept: the kit's storage by default, or the app's account, by the track's `id`. */
  resumeStore?: PlayerPlaces
}

/** Places in recordings, in seconds. `null` forgets one. */
export interface PlayerPlaces {
  get: (track: PlayerTrack) => number | null | undefined | Promise<number | null | undefined>
  set: (track: PlayerTrack, seconds: number | null) => unknown
}

/** What was last taken out of the queue. */
export interface PlayerRemoval {
  tracks: readonly PlayerTrack[]
  /** The whole queue was cleared. */
  cleared: boolean
}

/** The last of a sleep timer, in ms, over which the sound goes down. */
const SLEEP_FADE = 8000

/** A sleep timer: minutes or the end of the track, and the moment (epoch ms) it runs out, when it is minutes. */
export interface PlayerSleep {
  after: number | "track"
  until?: number
}

export interface AudioPlayer extends Raw<object> {
  /** The queue in the order it plays, played tracks included. */
  readonly entries: ComputedRef<readonly QueueEntry[]>
  readonly index: ComputedRef<number>
  readonly entry: ComputedRef<QueueEntry | null>
  readonly track: ComputedRef<PlayerTrack | null>
  readonly status: ComputedRef<PlayerStatus>
  /** The person wants it to play, sound or not yet: what the play button shows. */
  readonly wantsPlay: Readonly<Ref<boolean>>
  /** The play button shows a pause: it plays or is about to, and nothing is in the way. */
  readonly showsPause: ComputedRef<boolean>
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
  /** The current track's chapters, and the place of the one being played (-1 without any). */
  readonly chapters: ComputedRef<readonly PlayerChapter[]>
  readonly chapter: ComputedRef<number>
  /** Seconds a step back or forward takes. */
  readonly skipSeconds: number
  readonly hasNext: ComputedRef<boolean>
  readonly hasPrevious: ComputedRef<boolean>
  readonly volume: ComputedRef<number>
  readonly muted: ComputedRef<boolean>
  readonly rate: ComputedRef<number>
  readonly repeat: ComputedRef<RepeatMode>
  readonly shuffle: ComputedRef<boolean>
  /** The sleep timer that is running, if any. */
  readonly sleep: Readonly<Ref<PlayerSleep | null>>
  /** What `undo` would put back now, or null. */
  readonly undoable: ComputedRef<PlayerRemoval | null>
  /** Seconds a removal can be undone for. */
  readonly undoSeconds: number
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
  /**
   * Puts the last removal back in its place: false when there is nothing to put
   * back any more. What plays goes on; only when the track being played was
   * itself taken out, and nothing else was chosen since, does it return, at the
   * second it was left.
   */
  undo(): boolean
  setVolume(volume: number): void
  setMuted(muted: boolean): void
  setRate(rate: number): void
  setRepeat(mode: RepeatMode): void
  /** Off, the whole queue, this track, and off again: what a repeat button does. */
  cycleRepeat(): void
  setShuffle(on: boolean): void
  /** Stops the music by itself: after so many minutes, fading out over the last seconds, or at the end of this track. Null calls it off. */
  setSleep(after: number | "track" | null): void
  destroy(): void
}

/** The part of a player that has a volume: what LpPlayerVolume needs. */
export type PlayerSound = Pick<AudioPlayer, "volume" | "muted" | "setVolume" | "setMuted">

/** Recordings whose place is kept by default, the latest ones. */
const PLACES = 200
/** Nearer than this to either end, in seconds, a recording starts over. */
const EDGE = 10
const isPlaces = (value: unknown): value is Record<string, number> => !!value && typeof value === "object" && !Array.isArray(value) && Object.values(value).every((one) => typeof one === "number")

const asList = (tracks: PlayerTrack | readonly PlayerTrack[]): readonly PlayerTrack[] =>
  Array.isArray(tracks) ? (tracks as readonly PlayerTrack[]) : [tracks as PlayerTrack]

export function createAudioPlayer(options: AudioPlayerOptions = {}): AudioPlayer {
  // Detached: the player outlives the component that happened to ask for it first.
  const scope = effectScope(true)
  // Raw, so a player kept in reactive() or in data() still has its refs as refs.
  return markRaw(scope.run(() => build(options, scope))!)
}

function build(options: AudioPlayerOptions, scope: EffectScope): AudioPlayer {
  const remember = options.remember ?? true
  const skipSeconds = options.skipSeconds ?? 15
  /* One ref for every player of the name: nothing is copied between them. */
  const { value: settings, release: releaseSound } = sharedSound(remember && `lp-player:${remember === true ? "sound" : remember}`, options.storage)
  const repeat = ref<RepeatMode>(settings.value.repeat)

  const queue = shallowRef<QueueState>({ ...EMPTY_QUEUE, shuffle: settings.value.shuffle })
  const entry = computed(() => queue.value.entries[queue.value.index] ?? null)
  const track = computed(() => entry.value?.track ?? null)
  const chapters = computed(() => track.value?.chapters ?? [])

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

  /*
   * The queue between visits. Read once the page is alive (the server drew it
   * without one); from then on written with every change of the queue, on a
   * pause, and every few seconds of playing.
   */
  const keep = options.rememberQueue
  const saved = usePersisted<SavedQueue | null>(keep && `lp-player:${keep === true ? "queue" : keep}`, null, { storage: options.storage, validate: isSavedQueue as (value: unknown) => value is SavedQueue | null })
  if (keep) {
    const save = () => (saved.value = saveQueue(queue.value, Math.floor(position())))
    const follow = () => {
      if (saved.value && !entry.value) {
        queue.value = restoreQueue(saved.value)
        place(saved.value.at)
      }
      scope.run(() => {
        watch([queue, wantsPlay], save)
        watch(time, (now) => Math.abs(now - (saved.value?.at ?? 0)) >= 5 && save())
      })
    }
    if (getCurrentInstance()) onMounted(follow)
    else follow()
  }

  /* Where each long recording was left. */
  const { resume } = options
  // One ref for all the players of a page: each with its own would write over the places of the others.
  const { value: places, release: releasePlaces } = sharedPersisted<Record<string, number>>(!!resume && !options.resumeStore && "lp-player:places", {}, { storage: options.storage, validate: isPlaces })
  const store: PlayerPlaces = options.resumeStore ?? {
    get: (one) => places.value[one.id],
    set(one, seconds) {
      const rest = Object.entries(places.value).filter(([id]) => id !== one.id)
      if (seconds === null && rest.length === Object.keys(places.value).length) return
      places.value = Object.fromEntries(seconds === null ? rest : [...rest.slice(1 - PLACES), [one.id, seconds]])
    },
  }
  /** The recording in the engine, once it is where it should be. */
  let settled: PlayerTrack | null = null
  let lastKept = 0
  /* The one in the engine may already not be the queue's current one. */
  const lengthOf = (one: PlayerTrack) => (known.value === Infinity ? 0 : known.value) || one.duration || 0
  const resumes = (one: PlayerTrack) => !!resume && !one.live && known.value !== Infinity && (resume === true || (typeof resume === "function" ? resume(one) : lengthOf(one) >= resume))
  /* A store that fails loses a place, not the music. */
  async function put(one: PlayerTrack, seconds: number | null) {
    try {
      await store.set(one, seconds)
    } catch {
      return
    }
  }
  function keepPlace() {
    if (!settled || !resumes(settled)) return
    const length = lengthOf(settled)
    const at = Math.floor(time.value)
    lastKept = at
    void put(settled, at < EDGE || (length && at > length - EDGE) ? null : at)
  }
  function forgetPlace() {
    if (settled && resumes(settled)) void put(settled, null)
    settled = null
  }
  if (resume) {
    watch(time, (now) => Math.abs(now - lastKept) >= 5 && keepPlace())
    watch(wantsPlay, (now) => now || keepPlace())
  }

  /** Under `preload: "none"`, a track chosen and not asked for yet, and the place in it when one is known. */
  let parked: { at?: number } | null = null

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
        connectSession()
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
      channel = new BroadcastChannel(typeof options.exclusive === "string" ? `lp-player:${options.exclusive}` : "lp-player")
      channel.onmessage = (event: MessageEvent<string>) => event.data !== tab && wantsPlay.value && pause()
    }
    return engine
  }

  /** The track's address, or null when there is none. */
  async function sourceOf(wanted: PlayerTrack): Promise<PlayerSource | null> {
    const src = options.resolve ? await options.resolve(wanted) : wanted.src
    return src || options.engine ? { track: wanted, src: src ?? "" } : null
  }

  /* `at` is where in the track to start, its kept place when not given; `play` whether to make sound. */
  function take(play: boolean, at?: number) {
    keepPlace()
    const current = entry.value
    let from: ReturnType<PlayerPlaces["get"]> = at
    if (from === undefined && current && resume && !current.track.live && (typeof resume !== "function" || resume(current.track))) {
      try {
        from = store.get(current.track)
      } catch {
        from = 0
      }
    }
    settled = null
    parked = null
    wantsPlay.value = play && !!current
    sounding.value = false
    blocked.value = false
    error.value = null
    offline.value = false
    known.value = 0
    buffered.value = 0
    place(typeof from === "number" ? from : 0)
    held = current?.key ?? ""
    if (!current) {
      session?.release()
      return engine?.unload()
    }
    if (!play && options.preload === "none") {
      const waits: { at?: number } = (parked = typeof from === "number" ? { at: from } : {})
      held = ""
      engine?.unload()
      if (from instanceof Promise) from.then((seconds) => parked === waits && waits.at === undefined && seconds && place((waits.at = seconds)), () => {})
      return
    }
    const mine = wake()
    const load = (source: PlayerSource | null) => {
      if (held !== current.key || engine !== mine) return
      settled = current.track
      lastKept = time.value
      if (source) mine.load(source, { play: wantsPlay.value, at: time.value })
      else onError("load")
    }
    if (from instanceof Promise) {
      // The person may have gone somewhere in the track while its place was asked for.
      const found = from.then((seconds) => void (held === current.key && !settled && !time.value && seconds && place(seconds)), () => {})
      return void Promise.all([sourceOf(current.track), found]).then(([source]) => load(source), () => load(null))
    }
    // A plain address is taken in the same tick: iOS only allows sound inside the press itself.
    if (!options.resolve && current.track.src) load({ track: current.track, src: current.track.src })
    else void sourceOf(current.track).then(load, () => load(null))
  }

  function prepareNext() {
    if (!engine?.prepare || options.preload === "none") return
    const at = repeat.value === "one" ? -1 : stepFrom(queue.value, 1, repeat.value === "all" && !queue.value.shuffle)
    const next = queue.value.entries[at]
    if (!next || next.track.live || at === queue.value.index) return engine.prepare(null)
    void sourceOf(next.track).then((source) => source && engine?.prepare?.(source), () => {})
  }

  function goTo(at: number, play = true, seconds?: number) {
    queue.value = { ...queue.value, index: at }
    take(play, seconds)
  }

  /* The sleep timer: the volume of the engine alone goes down, the person's own setting stays. */
  const sleep = shallowRef<PlayerSleep | null>(null)
  let sleepTimer: ReturnType<typeof setTimeout> | undefined
  const loudness = () => (settings.value.muted ? 0 : settings.value.volume)
  function setSleep(after: number | "track" | null) {
    clearTimeout(sleepTimer)
    if (sleep.value) engine?.setVolume(loudness())
    sleep.value = after === null ? null : after === "track" ? { after } : { after, until: Date.now() + after * 60_000 }
    if (sleep.value?.until) drowse()
  }
  /* Looked at by the clock: a tab in the background runs its timers late. */
  function drowse() {
    const left = (sleep.value?.until ?? 0) - Date.now()
    if (left <= 0) {
      pause()
      return setSleep(null)
    }
    if (left < SLEEP_FADE) engine?.setVolume(loudness() * (left / SLEEP_FADE))
    sleepTimer = setTimeout(drowse, left > SLEEP_FADE ? Math.min(left - SLEEP_FADE, 30_000) : 100)
  }

  function onEnded() {
    const ended = settled
    forgetPlace()
    if (sleep.value?.after === "track") {
      sleep.value = null
      const at = stepFrom(queue.value, 1, true)
      return goTo(Math.max(0, at), false)
    }
    if (repeat.value === "one") {
      settled = ended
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
    if (repeat.value !== "off") {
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
    const more = stepFrom(queue.value, 1, repeat.value === "all")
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
      forgetRemovals()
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
  function load(tracks: readonly PlayerTrack[], start = 0, at?: number) {
    forgetRemovals()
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
    take(true, parked ? parked.at : time.value)
  }
  function seek(seconds: number) {
    if (live.value || !entry.value) return
    const to = clamp(seconds, 0, duration.value || seconds)
    place(to)
    if (parked) return void (parked.at = to)
    if (resume) keepPlace()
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
    const at = stepFrom(queue.value, -1, repeat.value === "all")
    if (at >= 0) goTo(at, wantsPlay.value)
    else seek(0)
  }
  function next() {
    const at = stepFrom(queue.value, 1, false)
    if (at >= 0) goTo(at, wantsPlay.value)
    else if (repeat.value !== "off") advance(false)
  }

  /* What was taken out can be put back for a few seconds, the latest first. */
  const undoSeconds = options.undoSeconds ?? 8
  interface Removal extends PlayerRemoval {
    before: QueueState
    keys: readonly string[]
    /** The track being played, when it was among them. */
    current: { key: string; at: number; playing: boolean } | null
    /** What the queue was on right after. */
    after: string
    until: number
  }
  const removals = shallowRef<readonly Removal[]>([])
  let removalTimer: ReturnType<typeof setTimeout> | undefined
  function forgetRemovals() {
    clearTimeout(removalTimer)
    if (removals.value.length) removals.value = []
  }
  function expire() {
    const now = Date.now()
    clearTimeout(removalTimer)
    if (removals.value.some((one) => one.until <= now)) removals.value = removals.value.filter((one) => one.until > now)
    if (removals.value[0]) removalTimer = setTimeout(expire, removals.value[0].until - now)
  }
  /* Runs `change` on the queue and remembers how to take it back. */
  function removing(entries: readonly QueueEntry[], cleared: boolean, change: () => void) {
    const before = queue.value
    const current = entry.value && entries.includes(entry.value) ? { key: entry.value.key, at: position(), playing: wantsPlay.value } : null
    if (current) keepPlace()
    change()
    if (undoSeconds <= 0 || !entries.length) return
    removals.value = [...removals.value, { tracks: entries.map((one) => one.track), keys: entries.map((one) => one.key), cleared, before, current, after: entry.value?.key ?? "", until: Date.now() + undoSeconds * 1000 }]
    expire()
  }
  function undo(): boolean {
    expire()
    const last = removals.value.at(-1)
    if (!last) return false
    removals.value = removals.value.slice(0, -1)
    const untouched = (entry.value?.key ?? "") === last.after
    queue.value = restoreEntries(queue.value, last.before, last.keys)
    if (last.current && untouched) goTo(queue.value.entries.findIndex((one) => one.key === last.current!.key), last.current.playing, last.current.at)
    else if (sounding.value) prepareNext()
    return true
  }

  function remove(key: string) {
    const gone = queue.value.entries.find((one) => one.key === key)
    if (!gone) return
    const current = entry.value === gone
    removing([gone], false, () => {
      queue.value = removeEntry(queue.value, key)
      if (current) take(wantsPlay.value)
      else prepareNext()
    })
  }
  function setQueue(state: QueueState) {
    queue.value = state
    if (sounding.value) prepareNext()
  }

  function setRepeat(mode: RepeatMode) {
    repeat.value = mode
    settings.value = { ...settings.value, repeat: mode }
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
  watch(
    () => settings.value.rate,
    (rate) => engine?.setRate?.(rate),
    { flush: "sync" },
  )

  /* What the system shows and the buttons it has. Held from the first sound on, a pause included, until another player starts. */
  let session: MediaSessionClaim | null = null
  function connectSession() {
    if (options.mediaSession === false) return
    session ??= claimMediaSession({
      actions: [
        ["play", () => play()],
        ["pause", pause],
        ["stop", pause],
        ["nexttrack", next],
        ["previoustrack", previous],
        ["seekto", (d) => d.seekTime !== undefined && seek(d.seekTime)],
        ["seekbackward", (d) => seek(position() - (d.seekOffset ?? skipSeconds))],
        ["seekforward", (d) => seek(position() + (d.seekOffset ?? skipSeconds))],
      ],
      follow: (on) => [
        watch(
          track,
          (now) => {
            on.metadata = now
              ? new MediaMetadata({ title: now.title, artist: now.artist ?? "", album: now.album ?? "", artwork: now.cover ? [{ src: new URL(now.cover, document.baseURI).href }] : [] })
              : null
          },
          { immediate: true },
        ),
        watch(
          [status, duration, () => settings.value.rate, () => Math.abs(time.value - shown) > 1],
          () => {
            on.playbackState = status.value === "idle" ? "none" : wantsPlay.value ? "playing" : "paused"
            try {
              if (duration.value) on.setPositionState({ duration: duration.value, playbackRate: settings.value.rate, position: Math.min(position(), duration.value) })
              else on.setPositionState()
            } catch {
              return
            }
          },
          { immediate: true },
        ),
      ],
    })
    session?.take()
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
    showsPause: computed(() => wantsPlay.value && status.value !== "blocked"),
    chapters,
    chapter: computed(() => chapterAt(chapters.value, time.value)),
    skipSeconds,
    hasNext: computed(() => stepFrom(queue.value, 1, repeat.value !== "off") >= 0),
    hasPrevious: computed(() => !!entry.value),
    volume: computed(() => settings.value.volume),
    muted: computed(() => settings.value.muted),
    rate: computed(() => settings.value.rate),
    repeat: computed(() => repeat.value),
    shuffle: computed(() => queue.value.shuffle),
    sleep,
    setSleep,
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
    clear: () =>
      removing(queue.value.entries, true, () => {
        queue.value = { ...EMPTY_QUEUE, shuffle: settings.value.shuffle }
        take(false)
      }),
    undoable: computed(() => removals.value.at(-1) ?? null),
    undoSeconds,
    undo,
    setVolume,
    setMuted: (muted) => void (settings.value = { ...settings.value, muted }),
    setRate: (rate) => void (settings.value = { ...settings.value, rate }),
    setRepeat,
    cycleRepeat: () => setRepeat(({ off: "all", all: "one", one: "off" } as const)[repeat.value]),
    setShuffle(shuffle) {
      settings.value = { ...settings.value, shuffle }
      setQueue(shuffled(queue.value, shuffle))
    },
    destroy() {
      clearTimeout(sleepTimer)
      clearTimeout(removalTimer)
      session?.release()
      if (typeof window !== "undefined") window.removeEventListener("online", onOnline)
      channel?.close()
      engine?.destroy()
      engine = null
      scope.stop()
      releaseSound()
      releasePlaces()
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
