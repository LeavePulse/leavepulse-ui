import { describe, expect, test } from "bun:test"
import { AHEAD_LIMIT, CATCH_UP, createPlayhead } from "../src/composables/videoPlayhead"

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

  test("a pressed pause stops the bar where it was drawn while the picture slows on, forward included", () => {
    const { p, shown } = playFor(2.1, 25)
    p.stop(shown)
    // The eased stop: the element plays on for a while, Firefox's at full speed until the queued sound has played.
    let reading = shown
    for (let ms = 2116; ms < 2500; ms += 16) {
      reading += 0.016 * (ms < 2300 ? 1 : 0.1)
      expect(p.smooth(Math.floor(reading * 25) / 25, ms, 1, 6, shown)).toBe(shown)
    }
    // pause, then timeupdate, both reporting the frame the slowing picture came to rest on
    p.pause(shown)
    expect(p.settle(reading)).toBe(shown)
    expect(p.settle(reading)).toBe(shown)
    expect(p.stopped).toBe(true)
  })

  test("play after a stop catches up with the element instead of leaping to it", () => {
    const { p, shown: drawn } = playFor(2.1, 25)
    p.stop(drawn)
    const rest = drawn + 0.25
    p.resume()
    let shown = drawn
    let prev = drawn
    let reading = rest
    let caught = -1
    for (let ms = 3000; ms <= 5000; ms += 16) {
      reading = rest + Math.floor(((ms - 3000) / 1000) * 25) / 25
      shown = p.smooth(reading, ms, 1, 60, shown)
      expect(shown).toBeGreaterThanOrEqual(prev)
      // no frame moves the bar further than catching up allows: no leap
      expect(shown - prev).toBeLessThanOrEqual(0.016 * CATCH_UP + 1e-9)
      if (caught < 0 && shown >= reading) caught = ms
      prev = shown
    }
    expect(caught).toBeGreaterThan(3000)
    expect(caught).toBeLessThan(3600)
    expect(shown - reading).toBeLessThanOrEqual(AHEAD_LIMIT)
  })

  test("a seek or the end lets go of a stop", () => {
    const p = createPlayhead()
    p.stop(2)
    p.seek(4)
    expect(p.settle(3.5)).toBe(4)
    p.stop(5)
    p.release()
    expect(p.settle(6)).toBe(6)
  })

  test("an outside pause (media keys) still lets the drained frames move the bar forward", () => {
    const { p, shown } = playFor(2.1, 25)
    p.pause(shown)
    expect(p.settle(shown + 0.04)).toBe(shown + 0.04)
  })
})
