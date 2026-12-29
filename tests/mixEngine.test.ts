import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { createMixEngine, type MixEngineOptions } from "../src/composables/mixEngine"
import type { PlayerPart } from "../src/composables/playerQueue"

/** An <audio> that runs by the clock and has sound when the test says so. */
class Sound {
  static all: Sound[] = []
  onerror: (() => void) | null = null
  ondurationchange: (() => void) | null = null
  oncanplay: (() => void) | null = null
  onplaying: (() => void) | null = null
  onseeked: (() => void) | null = null
  onpause: (() => void) | null = null
  paused = true
  muted = false
  volume = 1
  playbackRate = 1
  preservesPitch = false
  seeking = false
  preload = ""
  readyState = 0
  duration = NaN
  error: { code: number } | null = null
  jumps: number[] = []
  private url: string | null = null
  private at = 0
  private since = 0
  constructor() {
    Sound.all.push(this)
  }
  static of = (name: string) => Sound.all.find((one) => one.url === `/${name}`)!
  get src() {
    return this.url ?? ""
  }
  set src(url: string) {
    this.url = url
    this.readyState = 0
    this.at = 0
    this.paused = true
  }
  getAttribute = () => this.url
  removeAttribute() {
    this.url = null
  }
  load() {
    this.readyState = 0
    this.at = 0
    this.duration = NaN
  }
  get moving() {
    return !this.paused && this.readyState > 2
  }
  get currentTime() {
    const at = this.moving ? this.at + ((performance.now() - this.since) / 1000) * this.playbackRate : this.at
    return Number.isNaN(this.duration) ? at : Math.min(at, this.duration)
  }
  set currentTime(seconds: number) {
    this.jumps.push(seconds)
    this.at = seconds
    this.since = performance.now()
  }
  get ended() {
    return this.currentTime >= this.duration
  }
  play() {
    this.at = this.currentTime
    this.since = performance.now()
    this.paused = false
    return Promise.resolve()
  }
  pause() {
    this.at = this.currentTime
    this.paused = true
  }
  /** The file is here. */
  ready(duration = 60) {
    this.at = this.currentTime
    this.since = performance.now()
    this.duration = duration
    this.readyState = 4
    this.ondurationchange?.()
    this.oncanplay?.()
  }
  /** It ran dry. */
  dry() {
    this.at = this.currentTime
    this.readyState = 2
  }
  /** Whether a person hears it. */
  get heard() {
    return this.moving && !this.muted && !this.ended
  }
}

const had = Object.getOwnPropertyDescriptor(globalThis, "Audio")
beforeEach(() => {
  Sound.all = []
  Object.defineProperty(globalThis, "Audio", { configurable: true, value: Sound })
})
const rigs: { destroy: () => void }[] = []
afterEach(() => {
  for (const one of rigs.splice(0)) one.destroy()
  if (had) Object.defineProperty(globalThis, "Audio", had)
  else delete (globalThis as { Audio?: unknown }).Audio
})

const part = (id: string, offset = 0, more: Partial<PlayerPart> = {}): PlayerPart => ({ id, src: `/${id}`, offset, ...more })
function rig(parts: PlayerPart[], options: MixEngineOptions = {}, at = 0) {
  const said: string[] = []
  let time = 0
  let duration = 0
  const mix = createMixEngine({ patience: 0.1, ...options })
  const engine = mix.engine({
    playing: () => void said.push("playing"),
    paused: () => void said.push("paused"),
    waiting: () => void (said.at(-1) !== "waiting" && said.push("waiting")),
    time: (seconds) => void (time = seconds),
    duration: (seconds) => void (duration = seconds),
    buffered() {},
    ended: () => void said.push("ended"),
    blocked: () => void said.push("blocked"),
    error: (cause) => void said.push(`error ${cause}`),
  })
  rigs.push(engine)
  const track = { id: "call", title: "Call", parts }
  engine.load({ track, src: "" }, { play: false, at })
  return { mix, engine, track, said, time: () => time, duration: () => duration, of: (id: string) => mix.parts.value.find((one) => one.id === id)! }
}

describe("several recordings as one", () => {
  test("a part may be the app's own way to open one, on an element of the app's", async () => {
    const said: string[] = []
    const open: PlayerPart["src"] = (el) => ((el.src = "/a"), said.push("open"), () => void said.push("close"))
    const element = () => (said.push("element"), new Sound() as unknown as HTMLAudioElement)
    const { engine } = rig([part("a", 0, { src: open })], { element })
    engine.play()
    Sound.of("a").ready()
    expect(Sound.of("a").heard).toBe(true)
    engine.unload()
    expect(said).toEqual(["element", "open", "close"])
  })

  test("every part plays from its own moment on one clock, and the length is that of the last to end", async () => {
    const { engine, said, duration } = rig([part("a"), part("b", 10), part("c", 100)], {}, 12)
    engine.play()
    for (const id of ["a", "b", "c"]) Sound.of(id).ready(30)
    expect(said.at(-1)).toBe("playing")
    expect(duration()).toBe(130)
    expect(Sound.of("a").currentTime).toBeCloseTo(12, 1)
    expect(Sound.of("b").currentTime).toBeCloseTo(2, 1)
    expect([Sound.of("a").heard, Sound.of("b").heard, Sound.of("c").paused]).toEqual([true, true, true])
  })

  test("a part begins at its moment, not at the next look", async () => {
    const { engine } = rig([part("a"), part("b", 0.06)])
    Sound.of("a").ready()
    Sound.of("b").ready()
    engine.play()
    expect(Sound.of("b").paused).toBe(true)
    await Bun.sleep(90)
    expect(Sound.of("b").heard).toBe(true)
    expect(Sound.of("a").currentTime - Sound.of("b").currentTime).toBeCloseTo(0.06, 1)
  })

  test("a part heard and not there yet holds the others, no longer than there is patience for, and catches up", async () => {
    const { engine, said, of } = rig([part("a"), part("b")])
    engine.play()
    Sound.of("a").ready()
    expect([said.at(-1), Sound.of("a").heard, of("b").waiting]).toEqual(["waiting", false, true])
    await Bun.sleep(400)
    expect([said.at(-1), Sound.of("a").heard]).toEqual(["playing", true])
    Sound.of("b").ready()
    expect(Sound.of("b").heard).toBe(true)
    expect(Math.abs(Sound.of("a").currentTime - Sound.of("b").currentTime)).toBeLessThan(0.05)
    expect(of("b").waiting).toBe(false)
  })

  test("the only one to be heard is waited for as long as it takes; a muted one holds nobody", async () => {
    const { mix, engine, said } = rig([part("a"), part("b")])
    mix.setMuted("b", true)
    engine.play()
    await Bun.sleep(300)
    expect(said).not.toContain("playing")
    Sound.of("a").ready()
    expect([said.at(-1), Sound.of("a").heard]).toEqual(["playing", true])
  })

  test("a seek while waiting is where it starts; a pause while waiting stays a pause", async () => {
    const { engine, said } = rig([part("a"), part("b", 5)])
    engine.play()
    engine.seek(20)
    Sound.of("a").ready()
    Sound.of("b").ready()
    expect(Sound.of("a").currentTime).toBeCloseTo(20, 1)
    expect(Sound.of("b").currentTime).toBeCloseTo(15, 1)
    Sound.of("a").dry()
    engine.seek(30)
    engine.pause()
    const before = said.length
    Sound.of("a").ready()
    await Bun.sleep(300)
    expect([said.length, Sound.of("a").paused, Sound.of("b").paused]).toEqual([before, true, true])
    engine.play()
    expect(Sound.of("a").currentTime).toBeCloseTo(30, 1)
  })

  test("a recording that has grown goes on from where it is, with the new voice in it", async () => {
    const { mix, engine, track, duration, said } = rig([part("a", 0, { duration: 60 })], {}, 5)
    Sound.of("a").ready(Infinity)
    engine.play()
    const a = Sound.of("a")
    const jumps = a.jumps.length
    mix.setParts(track, [part("a", 0, { duration: 80 }), part("b", 2, { duration: 100 })])
    expect(duration()).toBe(102)
    Sound.of("b").ready(100)
    await Bun.sleep(20)
    expect([Sound.of("a") === a, a.jumps.length, a.heard, Sound.of("b").heard]).toEqual([true, jumps, true, true])
    // One taken away is let go, the rest play on.
    const b = Sound.of("b")
    mix.setParts(track, [part("a", 0, { duration: 80 })])
    expect([b.src, b.paused, a.heard, said.includes("ended")]).toEqual(["", true, true, false])
  })

  test("a part that begins past the end of the others is still played", async () => {
    const { engine, said, time } = rig([part("a"), part("late", 0.2)])
    Sound.of("a").ready(0.05)
    Sound.of("late").ready(0.1)
    engine.play()
    await Bun.sleep(130)
    expect(said).not.toContain("ended")
    await Bun.sleep(110)
    expect(Sound.of("late").heard).toBe(true)
    await Bun.sleep(400)
    expect(said.at(-1)).toBe("ended")
    expect(time()).toBeCloseTo(0.3, 1)
  })

  test("a seek past the end of a part leaves it silent, and back brings it in", () => {
    const { engine } = rig([part("a"), part("b")])
    Sound.of("a").ready(60)
    Sound.of("b").ready(10)
    engine.play()
    engine.seek(30)
    expect([Sound.of("a").heard, Sound.of("b").paused]).toEqual([true, true])
    engine.seek(4)
    expect(Sound.of("b").heard).toBe(true)
  })

  test("listening to one is louder than mute, with add to several, and one of another track silences nobody", () => {
    const { mix, engine } = rig([part("a"), part("b"), part("c")])
    for (const id of ["a", "b", "c"]) Sound.of(id).ready()
    engine.play()
    const heard = () => ["a", "b", "c"].filter((id) => Sound.of(id).heard).join("")
    mix.setMuted("a", true)
    expect(heard()).toBe("bc")
    mix.setSolo("a", true)
    expect(heard()).toBe("a")
    mix.setSolo("b", true, { add: true })
    expect(heard()).toBe("ab")
    mix.setSolo("c", true)
    expect(heard()).toBe("c")
    mix.setSolo("c", false)
    mix.setSolo("elsewhere", true)
    expect(heard()).toBe("bc")
  })

  test("one that does not open is marked and tried again; an error only when none opens", () => {
    const { mix, engine, said, of } = rig([part("a"), part("b")])
    const fail = (id: string) => ((Sound.of(id).error = { code: 4 }), Sound.of(id).onerror!())
    Sound.of("a").ready()
    engine.play()
    fail("b")
    expect([of("b").failed, said.at(-1), Sound.of("a").heard]).toEqual([true, "playing", true])
    Sound.all.find((one) => one.src === "/b")!.src = "/b"
    mix.retry("b")
    expect(of("b").failed).toBe(false)
    Sound.of("b").ready()
    expect(Sound.of("b").heard).toBe(true)
    fail("a")
    fail("b")
    expect(said.at(-1)).toBe("error unsupported")
  })

  test("one listened to alone that breaks is let go, and a broken one cannot be chosen; a track not in the engine is told of too", () => {
    const { mix, engine, of } = rig([part("a"), part("b")])
    Sound.of("a").ready()
    Sound.of("b").ready()
    engine.play()
    mix.setSolo("b", true)
    expect(Sound.of("a").heard).toBe(false)
    Sound.of("b").onerror!()
    expect([of("b").solo, Sound.of("a").heard]).toEqual([false, true])
    mix.setSolo("b", true)
    expect(Sound.of("a").heard).toBe(true)
    const other = { id: "other", title: "Other", parts: [part("a"), part("x")] }
    mix.setMuted("x", true)
    expect(mix.partsOf(other).map((one) => one.audible)).toEqual([true, false])
    mix.setParts(other, [part("x")])
    expect(mix.partsOf(other).length).toBe(1)
  })

  test("sound that starts late starts late for all: the clock goes to it, and nobody is sent after the clock", async () => {
    const { engine, time } = rig([part("a"), part("b")])
    const [a, b] = [Sound.of("a"), Sound.of("b")]
    a.ready()
    b.ready()
    engine.play()
    const jumps = a.jumps.length + b.jumps.length
    a.currentTime -= 0.5
    b.currentTime -= 0.48
    await Bun.sleep(600)
    expect(a.jumps.length + b.jumps.length).toBe(jumps + 2)
    expect(Math.abs(time() - b.currentTime)).toBeLessThan(0.3)
  })

  test("one sent back to its place gets the time to begin there, and the rest do not wait for it", async () => {
    const { engine, said } = rig([part("a"), part("b")])
    const [a, b] = [Sound.of("a"), Sound.of("b")]
    a.ready()
    b.ready()
    engine.play()
    await Bun.sleep(550)
    b.currentTime = a.currentTime - 1
    const jumps = b.jumps.length
    b.dry()
    b.readyState = 4
    await Bun.sleep(260)
    expect(b.jumps.length).toBe(jumps + 1)
    b.dry()
    await Bun.sleep(400)
    expect([b.jumps.length, a.heard, said.at(-1)]).toEqual([jumps + 1, true, "playing"])
  })

  test("the same track loaded again keeps its sound and its length; another by the same people has its own", () => {
    const { mix, engine, track, duration } = rig([part("a"), part("b")])
    Sound.of("a").ready(30)
    Sound.of("b").ready(40)
    const a = Sound.of("a")
    engine.load({ track, src: "" }, { play: true, at: 0 })
    expect([duration(), a.src, a.heard, Sound.all.length]).toEqual([40, "/a", true, 2])
    const next = { id: "next", title: "Next", parts: [part("a")] }
    expect(mix.partsOf(next)[0]!.duration).toBeUndefined()
    engine.load({ track: next, src: "" }, { play: false, at: 0 })
    expect(mix.parts.value[0]!.duration).toBeUndefined()
  })

  test("one on its way to its place is not told to play before it is there", async () => {
    const { engine } = rig([part("a"), part("b")])
    const [a, b] = [Sound.of("a"), Sound.of("b")]
    a.ready()
    b.readyState = 1
    b.seeking = true
    engine.play()
    expect([a.paused, b.paused]).toEqual([true, true])
    b.seeking = false
    b.ready()
    expect([a.heard, b.heard]).toEqual([true, true])
  })

  test("a small drift is left alone, a larger one is a jump, and the speed is never bent for it", async () => {
    const { engine } = rig([part("a"), part("b")])
    const [a, b] = [Sound.of("a"), Sound.of("b")]
    a.ready()
    b.ready()
    engine.play()
    engine.setRate!(1.5)
    b.currentTime = a.currentTime - 0.08
    const jumps = b.jumps.length
    await Bun.sleep(800)
    expect(b.jumps.length).toBe(jumps)
    b.currentTime = a.currentTime - 1
    await Bun.sleep(300)
    expect(b.jumps.length).toBe(jumps + 2)
    expect(Math.abs(a.currentTime - b.currentTime)).toBeLessThan(0.05)
    expect([a.playbackRate, b.playbackRate]).toEqual([1.5, 1.5])
  })

  test("one that lands late every time is sent further ahead, until it lands with the rest", async () => {
    const { engine } = rig([part("a"), part("b")])
    const [a, b] = [Sound.of("a"), Sound.of("b")]
    a.ready()
    b.ready()
    // Each move costs it 0.2 s before it sounds.
    const place = Object.getOwnPropertyDescriptor(Sound.prototype, "currentTime")!
    let moves = 0
    Object.defineProperty(b, "currentTime", { configurable: true, get: () => place.get!.call(b), set: (to: number) => (moves++, place.set!.call(b, to - 0.2)) })
    engine.play()
    b.currentTime = a.currentTime
    moves = 0
    await Bun.sleep(1800)
    expect(moves).toBe(1)
    expect(Math.abs(a.currentTime - b.currentTime)).toBeLessThan(0.05)
  })

  test("addresses asked for are waited for, a late one for a part that is gone is dropped, a refusal is a failure", async () => {
    const answers: Record<string, (url: string) => void> = {}
    const { mix, engine, track, of, said } = rig([{ id: "a" }, { id: "b" }, { id: "c" }], { resolve: (one) => (one.id === "c" ? Promise.reject(new Error("no")) : new Promise((done) => (answers[one.id] = done))) })
    engine.play()
    await Bun.sleep(1)
    expect(of("c").failed).toBe(true)
    mix.setParts(track, [{ id: "a" }])
    answers.b!("/b")
    answers.a!("/a")
    await Bun.sleep(1)
    expect(Sound.of("b")).toBeUndefined()
    Sound.of("a").ready()
    expect(said.at(-1)).toBe("playing")
  })

  test("the output taken away is a pause of all; a track without parts plays by its own src", () => {
    const { engine, said } = rig([part("a"), part("b")])
    Sound.of("a").ready()
    Sound.of("b").ready()
    engine.play()
    Sound.of("a").pause()
    Sound.of("a").onpause!()
    expect([said.at(-1), Sound.of("b").paused]).toEqual(["paused", true])
    engine.load({ track: { id: "one", title: "One" }, src: "/one" }, { play: true, at: 0 })
    Sound.of("one").ready()
    expect(Sound.of("one").heard).toBe(true)
    // The elements a press has unlocked are used again.
    expect(Sound.all.length).toBe(2)
  })
})
