import { describe, expect, test } from "bun:test"
import { AHEAD_LIMIT, createPlayhead } from "../src/composables/videoPlayhead"

/* Plays a video whose frames come `fps` times a second for `seconds`, the way tick() reads it, and returns the playhead and the last bar position. */
function playFor(seconds: number, fps: number, start = 0) {
  const p = createPlayhead()
  p.release()
  let shown = start
  let reading = start
  for (let ms = 0; ms <= seconds * 1000; ms += 16) {
    reading = start + Math.floor(((ms / 1000) * fps)) / fps
    shown = p.smooth(reading, ms, 1, 7200, shown)
  }
  return { p, shown, reading }
}

describe("playhead", () => {
  test("a pause leaves the bar where it was drawn, whatever the element reports", () => {
    const { p, shown, reading } = playFor(3.1, 2)
    expect(shown).toBeGreaterThan(reading)
    expect(shown - reading).toBeLessThanOrEqual(AHEAD_LIMIT)
    p.pause(shown)
    // the pause event, then timeupdate, both reporting the frame's time
    expect(p.settle(reading)).toBe(shown)
    expect(p.settle(reading)).toBe(shown)
  })

  test("a long video's keyframe seconds back does not pull a paused bar back", () => {
    const { p, shown } = playFor(3725.4, 30, 3720)
    p.pause(shown)
    // WebKitGTK lands a seek on the keyframe before and reports it on seeked and every timeupdate
    expect(p.settle(3718)).toBe(shown)
    expect(p.settle(3718)).toBe(shown)
  })

  test("a seek asked for here keeps the bar on the target, not on the keyframe the element lands on", () => {
    const p = createPlayhead()
    p.seek(1800.5)
    expect(p.settle(1796)).toBe(1800.5)
    expect(p.settle(1800.5)).toBe(1800.5)
  })

  test("a paused bar still moves forward (playback draining, the end)", () => {
    const p = createPlayhead()
    p.pause(10)
    expect(p.settle(10.04)).toBe(10.04)
    expect(p.settle(10)).toBe(10.04)
  })

  test("a seek from outside lets go: the element leads again", () => {
    const p = createPlayhead()
    p.pause(50)
    p.release()
    expect(p.settle(12)).toBe(12)
    expect(p.held).toBeNull()
  })

  test("resuming after a pause does not step back either", () => {
    const { p, shown, reading } = playFor(3.1, 2)
    p.pause(shown)
    p.release()
    expect(p.smooth(reading, 10_000, 1, 7200, shown)).toBe(shown)
  })

  test("while playing the bar never goes back and never runs past AHEAD_LIMIT", () => {
    const p = createPlayhead()
    let shown = 0
    let prev = 0
    for (let ms = 0; ms <= 5000; ms += 16) {
      const reading = Math.floor((ms / 1000) * 3) / 3
      shown = p.smooth(reading, ms, 1, 60, shown)
      expect(shown).toBeGreaterThanOrEqual(prev)
      expect(shown - reading).toBeLessThanOrEqual(AHEAD_LIMIT + 1e-9)
      prev = shown
    }
  })
})
