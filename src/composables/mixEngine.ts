import { computed, reactive, ref, shallowReactive, shallowRef, type ComputedRef, type Ref } from "vue"
import { clamp } from "./clamp"
import { clearMedia, openMedia, type MediaInput } from "./mediaInput"
import type { PlayerEngine, PlayerEngineEvents, PlayerEngineFactory, PlayerErrorCause } from "./playerEngine"
import type { PlayerPart, PlayerTrack } from "./playerQueue"

/*
 * Plays the `parts` of a track as one recording: the voices of a call, each in
 * its own file and begun at its own moment.
 *
 *   const mix = createMixEngine()
 *   const player = createAudioPlayer({ engine: mix.engine })
 *   player.play({ id: "call", title: "Call", parts: [{ id: "ann", src, offset: 0 }, { id: "bob", src, offset: 12.4 }] })
 *   mix.setSolo("ann", true)
 *
 * - One clock over all of them. A part more than a tenth of a second off is
 *   sent back to its place. That is exact enough for voices, NOT for music:
 *   the stems of a song need to agree to the millisecond, and would sound
 *   doubled. Its speed is not bent to bring it back: every change of speed is
 *   a click in every browser, and a bend takes two of them, a jump one.
 * - A part that can be heard and has nothing to play yet holds the others, for
 *   `patience` seconds; then they go on and it catches up. A muted one holds
 *   nobody. One that does not open is marked `failed` and the rest play.
 * - A gain over 1, `leveling` and more than eight parts go through Web Audio,
 *   which hears silence in files of another site sent without CORS; those keep
 *   to a gain of 1 and an output of their own.
 * - One engine drives one player. A track without `parts` plays by its `src`.
 */

/** A part as it is now. */
export interface MixPart extends PlayerPart {
  muted: boolean
  solo: boolean
  gain: number
  /** Heard: not muted, or among those listened to alone. */
  audible: boolean
  /** Has nothing to play yet, though its moment has come. */
  waiting: boolean
  /** Its file does not open. `retry` tries it again. */
  failed: boolean
}

export interface MixEngineOptions {
  /** What a part plays, when it is needed, for parts without a `src`. */
  resolve?: (part: PlayerPart, track: PlayerTrack) => MediaInput | Promise<MediaInput>
  /** Evens out how loud the parts are (default false). */
  leveling?: boolean
  /** Seconds the others wait for a part that has nothing to play (default 5). */
  patience?: number
  /** For files of another site that allow it (CORS): lets them be louder than recorded and levelled. */
  crossOrigin?: "anonymous" | "use-credentials"
  /** Makes an element for a part, `new Audio()` without it: here the app sets another output, or its own way to the sound. */
  element?: () => HTMLAudioElement
  /**
   * Where the mix goes: a node of the app's own Web Audio graph (its effects,
   * its meter, a recorder). Every part then goes through Web Audio, in that
   * node's context, which stays the app's to close.
   */
  output?: AudioNode
}

export interface MixEngine {
  /** Hand it to the player: `createAudioPlayer({ engine: mix.engine })`. */
  engine: PlayerEngineFactory
  /** The parts of the track in the player. What was set for a part goes by its id and stays for the next track. */
  parts: ComputedRef<readonly MixPart[]>
  /** The same for any track: one waiting for a press (`preload: "none"`) is not in the engine yet, and can be muted all the same. */
  partsOf(track: PlayerTrack | null): readonly MixPart[]
  leveling: Readonly<Ref<boolean>>
  setMuted(id: string, muted: boolean): void
  /** Listen to one part alone, muted or not (a failed one cannot be chosen, and one that fails is let go); with `add`, to it beside those already chosen. */
  setSolo(id: string, solo: boolean, options?: { add?: boolean }): void
  /** 1 is as recorded, up to 4. */
  setGain(id: string, gain: number): void
  setLeveling(on: boolean): void
  /** Opens a failed part again. */
  retry(id: string): void
  /** Other parts for a track, playing or not: a recording that has grown. What plays goes on. */
  setParts(track: PlayerTrack, parts: readonly PlayerPart[]): void
}

/** Further off than this, in seconds, a part is sent to its place while all play. */
const FAR = 0.1
/** The same through Web Audio, where some browsers tell the time in steps of a quarter of a second. */
const FAR_WIRED = 0.3
/** Nearer than this it is left alone, always. */
const NEAR = 0.04
/** More parts than this share one output through Web Audio: an output each takes some browsers seconds to open. */
const MANY = 8
/** The most a part is sent ahead for being slow to begin. */
const LEAD = 0.4
/** A hiccup shorter than this, in ms, holds nobody. */
const HICCUP = 200
/** A move to a place that takes longer than this, ms, waits for more than the move. */
const STUCK = 1000
/** A part just sent to its place starts late by itself; judged sooner than this, ms, it would be sent again and again. */
const SETTLE = 500
const TICK = 250
/** `readyState` from which there is sound ahead. */
const FUTURE = 3
const MAX_GAIN = 4


interface Voice {
  part: PlayerPart
  el: HTMLAudioElement
  node: GainNode | null
  /** Asked to sound now; a stop without our asking means the system took the output. */
  going: boolean
  /** Touched inside a press once: a phone lets it start by itself after that. */
  unlocked: boolean
  /** When it ran dry, by the clock of the page; 0 while it has sound. */
  dry: number
  /** When it was last sent to a place or began, by the clock of the page. */
  moved: number
  /** Until when nobody waits for it: it is on its way back to its place, and the rest go on. */
  excused: number
  /** How far behind it lands, in seconds, for the next time. */
  lead: number
  /** The answer awaited from `resolve`, so a late one for a part that is gone is dropped. */
  asked: number
  /** What it was given, and how to take it away. */
  src: MediaInput | null
  close: () => void
}

export function createMixEngine(options: MixEngineOptions = {}): MixEngine {
  const patience = (options.patience ?? 5) * 1000
  const leveling = ref(options.leveling ?? false)
  const track = shallowRef<PlayerTrack | null>(null)
  const list = shallowRef<readonly PlayerPart[]>([])
  const muted = reactive(new Set<string>())
  const solo = reactive(new Set<string>())
  const gains = reactive(new Map<string, number>())
  const failed = reactive(new Set<string>())
  const waiting = reactive(new Set<string>())
  /* What the files themselves say, for parts given without a length. */
  const lengths = reactive(new Map<string, number>())
  const replaced = shallowReactive(new Map<string, readonly PlayerPart[]>())

  const heardIn = (parts: readonly PlayerPart[]) => {
    const alone = parts.some((part) => solo.has(part.id))
    return (id: string) => (alone ? solo.has(id) : !muted.has(id))
  }
  const heard = computed(() => heardIn(list.value))
  const audible = (id: string) => heard.value(id)
  const gainOf = (part: PlayerPart) => gains.get(part.id) ?? part.gain ?? 1

  const voices = new Map<string, Voice>()
  /* Elements a press has unlocked are kept for the parts of the next track. */
  const spare: Pick<Voice, "el" | "node" | "unlocked">[] = []
  let events: PlayerEngineEvents | null = null
  let context: BaseAudioContext | null = null
  let squash: DynamicsCompressorNode | null = null
  let master: GainNode | null = null
  let volume = 1
  let rate = 1
  let asks = 0
  let cause: PlayerErrorCause = "load"

  /* The clock: `base` seconds at `since`, running or not. */
  let wants = false
  let running = false
  let base = 0
  let since = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  /* What the file says, then what was given; one played to its end is as long as it was. */
  const lengthOf = (voice: Voice) => (voice.el.ended ? voice.el.currentTime : Number.isFinite(voice.el.duration) && voice.el.duration > 0 ? voice.el.duration : (voice.part.duration ?? lengths.get(voice.part.id) ?? 0))
  const startOf = (part: PlayerPart) => part.offset ?? 0
  const usable = () => [...voices.values()].filter((voice) => !failed.has(voice.part.id))
  /** The end of the last part, 0 while some length is still unknown. */
  function total(): number {
    let end = track.value?.duration ?? 0
    for (const voice of usable()) {
      const length = lengthOf(voice)
      if (!length) return 0
      end = Math.max(end, startOf(voice.part) + length)
    }
    return end
  }
  function now(): number {
    if (!running) return base
    const at = base + ((performance.now() - since) / 1000) * rate
    return Math.min(at, total() || at)
  }
  function set(seconds: number) {
    base = seconds
    since = performance.now()
  }

  /* Sound: the element's own volume, or a node of the graph once one is needed. */
  const reachable = (url: string) => !!options.crossOrigin || !/^https?:/.test(url) || new URL(url).origin === location.origin
  function wake() {
    if (context && "resume" in context && context.state !== "running") void (context as AudioContext).resume()
  }
  function wire(voice: Voice) {
    if (voice.node || !voice.src || (voice.el.src && !reachable(voice.el.src))) return
    context ??= options.output?.context ?? new AudioContext()
    if (!squash || !master) {
      squash = context.createDynamicsCompressor()
      squash.knee.value = 12
      squash.attack.value = 0.005
      squash.release.value = 0.2
      master = context.createGain()
      master.gain.value = volume
      squash.connect(master).connect(options.output ?? context.destination)
    }
    voice.node = context.createGain()
    const from = (context as AudioContext).createMediaElementSource(voice.el)
    from.connect(voice.node).connect(squash)
    if (wants) wake()
  }
  function level() {
    const graph = !!options.output || leveling.value || (wants && list.value.length > MANY) || list.value.some((part) => gainOf(part) > 1)
    for (const voice of voices.values()) {
      if (graph) wire(voice)
      voice.el.muted = !running || !audible(voice.part.id)
      const gain = gainOf(voice.part)
      if (voice.node) {
        voice.el.volume = 1
        voice.node.gain.value = gain
      } else voice.el.volume = volume * Math.min(1, gain)
    }
    if (squash) {
      squash.threshold.value = leveling.value ? -24 : 0
      squash.ratio.value = leveling.value ? 3 : 1
    }
    if (master && context) master.gain.setTargetAtTime(volume, context.currentTime, 0.015)
  }

  function open(part: PlayerPart): Voice {
    const kept = spare.pop()
    const el = kept?.el ?? (options.element?.() ?? new Audio())
    const voice: Voice = { part, el, node: kept?.node ?? null, unlocked: kept?.unlocked ?? false, going: false, dry: 0, moved: -SETTLE, excused: 0, lead: 0, asked: 0, src: null, close: () => {} }
    el.preload = "auto"
    if (options.crossOrigin) el.crossOrigin = options.crossOrigin
    el.onerror = () => voice.src && fail(voice, el.error?.code === 3 ? "decode" : el.error?.code === 4 ? "unsupported" : "load")
    el.ondurationchange = () => {
      const length = lengthOf(voice)
      if (length) lengths.set(voice.part.id, length)
      measure()
    }
    el.oncanplay = el.onplaying = el.onseeked = () => wants && beat()
    el.onpause = () => {
      if (!voice.going || !el.paused || el.ended || !running) return
      halt()
      events?.paused()
    }
    voices.set(part.id, voice)
    point(voice)
    return voice
  }
  /* Finds the address and gives it to the element. */
  function point(voice: Voice) {
    const { part, el } = voice
    const mine = (voice.asked = ++asks)
    const give = (url: MediaInput) => {
      if (voice.asked !== mine) return
      if (!url) return fail(voice, "load")
      if (voice.src !== url) {
        voice.close()
        voice.src = url
        if (typeof url === "string") {
          voice.close = () => {}
          el.src = url
        } else {
          clearMedia(el)
          voice.close = openMedia(el, url, (why) => voice.src === url && fail(voice, why))
        }
      }
      el.playbackRate = rate
      level()
      if (wants) beat()
    }
    const found = part.src ?? (track.value && options.resolve?.(part, track.value)) ?? ""
    if (found instanceof Promise) found.then(give, () => give(""))
    else give(found)
  }
  function drop(voice: Voice) {
    const { el } = voice
    voices.delete(voice.part.id)
    waiting.delete(voice.part.id)
    voice.asked = 0
    voice.going = false
    el.onerror = el.ondurationchange = el.oncanplay = el.onplaying = el.onseeked = el.onpause = null
    el.pause()
    voice.src = null
    voice.close()
    clearMedia(el)
    spare.push({ el, node: voice.node, unlocked: voice.unlocked })
  }
  function fail(voice: Voice, why: PlayerErrorCause) {
    const { id } = voice.part
    if (voices.get(id) !== voice || failed.has(id)) return
    cause = why
    failed.add(id)
    waiting.delete(id)
    // Listened to alone, it would leave silence.
    solo.delete(id)
    level()
    rest(voice)
    if (!usable().length) {
      halt()
      events?.error(cause)
      return
    }
    measure()
    if (wants) beat()
  }
  let told = 0
  function measure() {
    const all = total()
    if (all && all !== told) events?.duration((told = all))
  }

  function rest(voice: Voice) {
    voice.going = false
    if (!voice.el.paused) voice.el.pause()
  }
  function sound(voice: Voice) {
    voice.going = true
    if (!voice.el.paused) return
    voice.moved = performance.now()
    voice.unlocked = true
    voice.el.play().catch((error: DOMException) => {
      if (error.name !== "NotAllowedError" || !wants || !voice.going) return
      halt()
      events?.blocked()
    })
  }
  function halt() {
    set(now())
    wants = running = false
    clearTimeout(timer)
    waiting.clear()
    for (const voice of voices.values()) {
      voice.dry = 0
      rest(voice)
    }
  }

  /**
   * The time, by the parts themselves. Sound starts some way behind the call
   * for it, more with many parts or a busy machine; when most of them are late
   * by the same it is the clock that is wrong, and it goes to them rather than
   * each being sent after it: a move is a break in the sound, and dear with
   * many. One that has just begun or been moved has no say yet.
   */
  function heed(): number {
    const at = now()
    if (!running) return at
    const offs: number[] = []
    let all = 0
    let far = FAR
    for (const voice of voices.values()) {
      const { el, part } = voice
      if (!voice.going || el.paused || el.ended) continue
      all++
      far = Math.max(far, farOf(voice))
      if (!el.seeking && el.readyState >= FUTURE && performance.now() - voice.moved > SETTLE) offs.push(el.currentTime + startOf(part) - at)
    }
    const to = offs.sort((a, b) => a - b)[offs.length >> 1]
    if (to === undefined || Math.abs(to) < (far > FAR ? far : NEAR / 2)) return at
    if (offs.filter((off) => Math.abs(off - to) < far).length * 2 <= all) return at
    set(Math.max(0, at + to))
    return base
  }

  /**
   * One look at everything: who should sound, where each is, who is waited
   * for. Runs a few times a second, at the moment a part begins, and whenever
   * an element has news.
   */
  function beat(jump = false) {
    clearTimeout(timer)
    if (!wants) return
    const time = performance.now()
    const at = jump ? now() : heed()
    const end = total()
    if (end && at >= end) {
      halt()
      set(end)
      events?.time(end)
      events?.ended()
      return
    }

    const active: Voice[] = []
    let soon = TICK
    for (const voice of usable()) {
      const local = at - startOf(voice.part)
      const length = lengthOf(voice)
      if (local < 0) soon = Math.min(soon, (-local / rate) * 1000)
      if (local < 0 || (length && local >= length)) {
        voice.dry = 0
        waiting.delete(voice.part.id)
        rest(voice)
        continue
      }
      active.push(voice)
      // Within a breath of its end there is never sound ahead.
      const dry = voice.el.readyState < FUTURE && !(running && time < voice.excused) && !(length && local > length - 0.3 && voice.el.readyState > 1)
      if (!dry) voice.dry = 0
      else voice.dry ||= time
    }

    /*
     * Whoever is heard and dry holds the rest: at once while the clock stands,
     * after a hiccup while it runs, and no longer than there is patience for,
     * as long as somebody else can be heard meanwhile.
     */
    const aloud = active.filter((voice) => audible(voice.part.id))
    const others = aloud.some((voice) => !voice.dry)
    const held = aloud.filter((voice) => voice.dry && (!running || time - voice.dry > HICCUP) && !(others && time - voice.dry > patience))
    const back = new Set<Voice>()
    for (const voice of active) {
      if (!voice.dry && waiting.has(voice.part.id)) back.add(voice)
      if (voice.dry && (held.includes(voice) || time - voice.dry > HICCUP)) waiting.add(voice.part.id)
      else waiting.delete(voice.part.id)
    }
    if (held.length) {
      if (running) {
        set(at)
        running = false
        level()
      }
      events?.waiting()
      // The dry ones are told to play, silently: a phone loads nothing for one that stands. Not one on its way
      // to its place: it would run past it, be sent back, and many together would never all be ready.
      for (const voice of active) {
        const local = at - startOf(voice.part)
        if (Math.abs(voice.el.currentTime - local) > farOf(voice) && !voice.el.seeking) voice.el.currentTime = local
        if (voice.dry && (!voice.el.seeking || time - voice.dry > STUCK)) sound(voice)
        else rest(voice)
      }
      timer = setTimeout(beat, TICK)
      return
    }

    const starts = !running
    if (starts) {
      set(base)
      running = true
      level()
    }
    for (const voice of active) follow(voice, at - startOf(voice.part), jump, starts || back.has(voice))
    events?.time(at)
    if (starts) events?.playing()
    timer = setTimeout(beat, Math.max(4, soon))
  }
  /** Brings a part to its place on the clock. */
  const farOf = (voice: Voice) => (voice.node ? FAR_WIRED : FAR)
  function follow(voice: Voice, local: number, jump: boolean, back: boolean) {
    const { el } = voice
    const off = el.currentTime - local
    const far = Math.abs(off)
    const time = performance.now()
    const settled = time - voice.moved > SETTLE
    if (!el.seeking && (far > farOf(voice) ? settled || jump || back : jump && far > NEAR)) {
      // What it lost by the last move or the start it will lose again.
      if (settled && far < LEAD && time - voice.moved < SETTLE * 4) voice.lead = clamp(voice.lead - off, 0, LEAD)
      el.currentTime = local + (jump ? 0 : voice.lead * rate)
      voice.moved = time
      voice.excused = jump ? 0 : time + SETTLE
    }
    if (el.playbackRate !== rate) el.playbackRate = rate
    sound(voice)
  }

  function start() {
    wants = true
    level()
    wake()
    // Everything a press may unlock, while it lasts.
    for (const voice of usable()) {
      if (voice.unlocked || !voice.src) continue
      voice.unlocked = true
      voice.el.muted = true
      voice.el.play().catch(() => {})
      voice.el.pause()
    }
    beat(true)
  }

  function take(parts: readonly PlayerPart[]) {
    const ids = new Set(parts.map((part) => part.id))
    for (const voice of [...voices.values()]) if (!ids.has(voice.part.id)) drop(voice)
    for (const id of [...failed]) if (!ids.has(id)) failed.delete(id)
    list.value = parts
    for (const part of parts) {
      const voice = voices.get(part.id)
      if (!voice) {
        open(part)
        continue
      }
      const moved = voice.part.src !== part.src
      voice.part = part
      if (moved) {
        failed.delete(part.id)
        point(voice)
      }
    }
    level()
    measure()
  }

  function engine(given: PlayerEngineEvents): PlayerEngine {
    events = given
    return {
      load({ track: one, src }, { play, at }) {
        halt()
        // The same one again (it ended, or a repeat) has its sound here already.
        const again = one.id === track.value?.id
        for (const voice of [...voices.values()]) if (!again || failed.has(voice.part.id)) drop(voice)
        if (!again) lengths.clear()
        failed.clear()
        told = 0
        track.value = one
        set(at)
        take(replaced.get(one.id) ?? one.parts ?? [{ id: one.id, title: one.title, src, duration: one.duration }])
        if (!list.value.length) return events?.error("load")
        if (play) start()
      },
      play: start,
      pause: halt,
      seek(seconds) {
        set(seconds)
        if (wants) beat(true)
      },
      setVolume(next) {
        volume = next
        level()
      },
      setRate(next) {
        set(now())
        rate = next
        for (const { el } of voices.values()) el.playbackRate = next
      },
      unload() {
        halt()
        track.value = null
        take([])
      },
      destroy() {
        halt()
        track.value = null
        take([])
        spare.length = 0
        if (context && !options.output) void (context as AudioContext).close()
        squash?.disconnect()
        master?.disconnect()
        context = squash = master = null
        events = null
      },
    }
  }

  const changed = () => {
    level()
    if (wants) beat()
  }
  const describe = (parts: readonly PlayerPart[]): readonly MixPart[] => {
    const reaches = heardIn(parts)
    return parts.map((part) => ({
      ...part,
      duration: part.duration ?? (parts === list.value ? lengths.get(part.id) : undefined),
      muted: muted.has(part.id),
      solo: solo.has(part.id),
      gain: gainOf(part),
      audible: reaches(part.id),
      waiting: waiting.has(part.id),
      failed: failed.has(part.id),
    }))
  }
  return {
    engine,
    leveling,
    parts: computed(() => describe(list.value)),
    partsOf: (one) => describe(one ? (one.id === track.value?.id ? list.value : (replaced.get(one.id) ?? one.parts ?? [])) : []),
    setMuted(id, on) {
      if (on) muted.add(id)
      else muted.delete(id)
      changed()
    },
    setSolo(id, on, { add = false } = {}) {
      if (on && failed.has(id)) return
      if (!add) solo.clear()
      if (on) solo.add(id)
      else solo.delete(id)
      changed()
    },
    setGain(id, gain) {
      gains.set(id, clamp(gain, 0, MAX_GAIN))
      changed()
    },
    setLeveling(on) {
      leveling.value = on
      changed()
    },
    retry(id) {
      const voice = voices.get(id)
      if (!voice || !failed.delete(id)) return
      voice.src = null
      point(voice)
    },
    setParts(one, parts) {
      replaced.set(one.id, parts)
      if (track.value?.id !== one.id) return
      take(parts)
      if (wants) beat()
    },
  }
}
