import { describe, expect, test } from "bun:test"
import { classifyWheel } from "../src/composables/useWheelValue"

describe("classifyWheel", () => {
  test("Chromium's ~100px jump with nothing sideways is a notch, its sign the direction", () => {
    expect(classifyWheel(0, 100, 0, 100)).toEqual({ kind: "notch", delta: 100 })
    expect(classifyWheel(0, -120, 0, -120)).toEqual({ kind: "notch", delta: -120 })
  })
  test("Firefox's line mode is a notch however small", () => {
    expect(classifyWheel(0, 48, 1, 3)).toEqual({ kind: "notch", delta: 48 })
  })
  test("small vertical deltas are a touchpad swipe along y", () => {
    expect(classifyWheel(0, 8, 0, 8)).toEqual({ kind: "y", delta: 8 })
    expect(classifyWheel(2, 39, 0, 39)).toEqual({ kind: "y", delta: 39 })
  })
  test("a mostly sideways delta is a move along x, even a big one", () => {
    expect(classifyWheel(10, 3, 0, 3)).toEqual({ kind: "x", delta: 10 })
    expect(classifyWheel(-100, 0, 0, 0)).toEqual({ kind: "x", delta: -100 })
    // Shift + wheel: the caller has already moved the roll to x.
    expect(classifyWheel(100, 0, 0, 100)).toEqual({ kind: "x", delta: 100 })
  })
})
