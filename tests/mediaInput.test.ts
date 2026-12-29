import { describe, expect, test } from "bun:test"
import { levelOf, levelsOf, audioLevels } from "../src/composables/audioLevels"
import { createHtmlEngine, htmlEngine, type PlayerEngineEvents } from "../src/composables/playerEngine"
import { createQueue, saveQueue } from "../src/composables/playerQueue"
import { transcoderOf } from "../src/composables/videoTranscode"

/** Just enough of an <audio> to see what it was given. */
class El extends EventTarget {
  src = ""
  srcObject: unknown = null
  volume = 1
  playbackRate = 1
  currentTime = 0
  duration = NaN
  readyState = 0
  loads = 0
  getAttribute = () => this.src || null
  removeAttribute() {
    this.src = ""
  }
  load() {
    this.loads++
  }
  pause() {}
  play = () => Promise.resolve()
}
const events = (said: string[]): PlayerEngineEvents => {
  const quiet = () => {}
  return { playing: quiet, paused: quiet, waiting: quiet, time: quiet, duration: quiet, buffered: quiet, ended: quiet, blocked: quiet, error: (cause) => void said.push(cause) }
}
const track = { id: "a", title: "A" }

describe("the html engine", () => {
  test("plays through elements the app makes, and an opener is let go with its track", () => {
    const made: El[] = []
    const said: string[] = []
    const engine = htmlEngine({ element: () => (made.push(new El()), made.at(-1) as unknown as HTMLAudioElement) })(events(said))
    let failed!: (cause?: "decode") => void
    engine.load({ track, src: (el, { fail }) => ((failed = fail), said.push("open"), (el.src = "hls"), () => void said.push("close")) }, { play: false, at: 0 })
    failed("decode")
    engine.load({ track, src: "/b" }, { play: false, at: 0 })
    failed("decode")
    expect(said).toEqual(["open", "decode", "close"])
    expect(made.some((el) => el.src === "/b")).toBe(true)
  })

  test("is still an engine factory by itself", () => {
    const had = Object.getOwnPropertyDescriptor(globalThis, "Audio")
    Object.defineProperty(globalThis, "Audio", { configurable: true, value: El })
    try {
      expect(typeof createHtmlEngine(events([])).load).toBe("function")
    } finally {
      if (had) Object.defineProperty(globalThis, "Audio", had)
      else delete (globalThis as { Audio?: unknown }).Audio
    }
  })
})

test("a remembered queue keeps addresses and leaves out what storage cannot hold", () => {
  const state = createQueue([
    { ...track, src: "/a" },
    { id: "b", title: "B", src: new Blob(["x"]) },
    { id: "c", title: "C", parts: [{ id: "p", src: () => {} }, { id: "q", src: "/q" }] },
  ], 0)
  const saved = JSON.parse(JSON.stringify(saveQueue(state, 0)))
  expect(saved.tracks.map((one: { src?: unknown }) => one.src)).toEqual(["/a", undefined, undefined])
  expect(saved.tracks[2].parts).toEqual([{ id: "p" }, { id: "q", src: "/q" }])
})

describe("levels", () => {
  const audio = { channels: [new Float32Array([0, 0.5, 0, 0]), new Float32Array([0, 0, -1, 0])], sampleRate: 20 }
  test("of sound already decoded: the loudest of the channels in every step", () => {
    expect(levelsOf(audio, 100)).toEqual({ levels: new Uint8Array([levelOf(0.5), levelOf(1)]), stepMs: 100, durationMs: 200 })
  })
  test("by the app's decoder, over the app's own fetch", async () => {
    const asked: string[] = []
    const made = await audioLevels("app:one", { stepMs: 100, request: async (url) => (asked.push(url), new ArrayBuffer(8)), decode: (bytes) => (asked.push(String(bytes.byteLength)), audio) })
    expect(asked).toEqual(["app:one", "8"])
    expect(made.levels.length).toBe(2)
  })
})

test("a transcoder given in part keeps the browser's for the rest", () => {
  const estimate = () => null
  const mine = transcoderOf({ estimate })
  expect(mine.estimate({} as never, {} as never)).toBe(null)
  expect([typeof mine.probe, typeof mine.available, typeof mine.transcode]).toEqual(["function", "function", "function"])
})
