import { computed, reactive, ref, shallowReactive, shallowRef, type ComputedRef, type Ref } from "vue"
import { clamp } from "./clamp"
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
 * - One clock over all of them. A part that drifts is brought back by up to 3%
 *   of speed, which is not heard, and by a jump once it is far off. That is
 *   exact enough for voices, NOT for music: the stems of a song need to agree
 *   to the millisecond, and would sound doubled.
 * - A part that can be heard and has nothing to play yet holds the others, for
 *   `patience` seconds; then they go on and it catches up. A muted one holds
 *   nobody. One that does not open is marked `failed` and the rest play.
 * - A gain over 1 and `leveling` go through Web Audio, which hears silence in
 *   files of another site sent without CORS; those keep to a gain of 1.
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
  /** The address of a part when it is needed, for parts without a `src`. */
  resolve?: (part: PlayerPart, track: PlayerTrack) => string | Promise<string>
  /** Evens out how loud the parts are (default false). */
  leveling?: boolean
  /** Seconds the others wait for a part that has nothing to play (default 5). */
  patience?: number
  /** For files of another site that allow it (CORS): lets them be louder than recorded and levelled. */
  crossOrigin?: "anonymous" | "use-credentials"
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

/** Further off than this, in seconds, a part jumps to its place. */
const FAR = 0.25
/** Nearer than this it is left alone. */
const NEAR = 0.04
/** How much faster or slower a part may run to come back. */
const BEND = 0.03
/** A hiccup shorter than this, in ms, holds nobody. */
const HICCUP = 200
const TICK = 250
/** `readyState` from which there is sound ahead. */
const FUTURE = 3
const MAX_GAIN = 4

type Pitched = HTMLAudioElement & { webkitPreservesPitch?: boolean }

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
  /** The answer awaited from `resolve`, so a late one for a part that is gone is dropped. */
  asked: number
}

/*
 * WebKit restarts its pipeline on every change of speed and the ear catches
 * it, so there a part only jumps.
 */
const bends = (el: Pitched) => "preservesPitch" in el && !("webkitPreservesPitch" in el && !("chrome" in globalThis))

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
  let context: AudioContext | null = null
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
  const lengthOf = (voice: Voice) => (voice.el.ended ? voice.el.currentTime : Number.isFinite(voice.el.duration) && voice.el.duration > 0 ? voice.el.duration : (voice.part.duration ?? 0))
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
  function wire(voice: Voice) {
    if (voice.node || !voice.el.src || !reachable(voice.el.src)) return
    context ??= new AudioContext()
    if (!squash || !master) {
      squash = context.createDynamicsCompressor()
      squash.knee.value = 12
      squash.attack.value = 0.005
      squash.release.value = 0.2
      master = context.createGain()
      master.gain.value = volume
      squash.connect(master).connect(context.destination)
    }
    voice.node = context.createGain()
    context.createMediaElementSource(voice.el).connect(voice.node).connect(squash)
    if (wants) void context.resume()
  }
  function level() {
    const graph = leveling.value || list.value.some((part) => gainOf(part) > 1)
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
    const el: Pitched = kept?.el ?? new Audio()
    const voice: Voice = { part, el, node: kept?.node ?? null, unlocked: kept?.unlocked ?? false, going: false, dry: 0, asked: 0 }
    el.preload = "auto"
    if (options.crossOrigin) el.crossOrigin = options.crossOrigin
    // A small bend of the speed must not be heard as a bend of the voice.
    el.preservesPitch = true
    if ("webkitPreservesPitch" in el) el.webkitPreservesPitch = true
    el.onerror = () => el.getAttribute("src") && fail(voice, el.error?.code === 3 ? "decode" : el.error?.code === 4 ? "unsupported" : "load")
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
    const give = (url: string) => {
      if (voice.asked !== mine) return
      if (!url) return fail(voice, "load")
      if (el.getAttribute("src") !== url) el.src = url
      el.playbackRate = rate
      level()
      if (wants) beat()
    }
    const found = part.src ?? (track.value && options.resolve?.(part, track.value)) ?? ""
    if (typeof found === "string") give(found)
    else found.then(give, () => give(""))
  }
  function drop(voice: Voice) {
    const { el } = voice
    voices.delete(voice.part.id)
    waiting.delete(voice.part.id)
    voice.asked = 0
    voice.going = false
    el.onerror = el.ondurationchange = el.oncanplay = el.onplaying = el.onseeked = el.onpause = null
    el.pause()
    el.removeAttribute("src")
    el.load()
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
   * One look at everything: who should sound, where each is, who is waited
   * for. Runs a few times a second, at the moment a part begins, and whenever
   * an element has news.
   */
  function beat(jump = false) {
    clearTimeout(timer)
    if (!wants) return
    const time = performance.now()
    const at = now()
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
      const dry = voice.el.readyState < FUTURE && !(length && local > length - 0.3 && voice.el.readyState > 1)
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
      // The dry ones are told to play, silently: a phone loads nothing for one that stands.
      for (const voice of active) {
        const local = at - startOf(voice.part)
        if (Math.abs(voice.el.currentTime - local) > NEAR && !voice.el.seeking) voice.el.currentTime = local
        if (voice.dry) sound(voice)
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
    for (const voice of active) follow(voice, at - startOf(voice.part), starts || jump || back.has(voice))
    events?.time(at)
    if (starts) events?.playing()
    timer = setTimeout(beat, Math.max(4, soon))
  }
  /** Brings a part to its place on the clock. */
  function follow(voice: Voice, local: number, jump: boolean) {
    const { el } = voice
    const off = el.currentTime - local
    const far = Math.abs(off)
    let speed = rate
    if (far > FAR || (jump && far > NEAR)) {
      if (!el.seeking) el.currentTime = local
    } else if (bends(el) && (far > NEAR || (el.playbackRate !== rate && far > NEAR / 4))) speed = rate * (1 - clamp(off / 2, -BEND, BEND))
    if (Math.abs(el.playbackRate - speed) > 0.001) el.playbackRate = speed
    sound(voice)
  }

  function start() {
    wants = true
    if (context && context.state !== "running") void context.resume()
    // Everything a press may unlock, while it lasts.
    for (const voice of usable()) {
      if (voice.unlocked || !voice.el.src) continue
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
        for (const voice of [...voices.values()]) drop(voice)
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
        void context?.close()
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
      duration: part.duration ?? lengths.get(part.id),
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
      voice.el.removeAttribute("src")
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
