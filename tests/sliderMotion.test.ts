import { describe, expect, test } from "bun:test"
import { WAKE_BARS, WAKE_RISE, barsCrossed, rubberband, stretchShift, wakeDecay, wakeEnergy } from "../src/components/slider"

describe("rubber ends", () => {
  test("gives about half at first, less and less after, never past the cap", () => {
    expect(rubberband(0)).toBe(0)
    expect(rubberband(4)).toBeGreaterThan(1.5)
    expect(rubberband(4)).toBeLessThan(2.3)
    expect(rubberband(200) / 200).toBeLessThan(rubberband(40) / 40)
    expect(rubberband(10_000)).toBeLessThan(28)
    expect(rubberband(-40)).toBe(-rubberband(40))
  })
  test("a point rides along by the share of the stretch before it", () => {
    expect(stretchShift(20, 1)).toBe(20)
    expect(stretchShift(20, 0)).toBe(0)
    expect(stretchShift(-20, 0)).toBe(-20)
    expect(stretchShift(-20, 1)).toBe(-0)
  })
})

describe("wake", () => {
  test("36 bars, up to 2.6x tall", () => {
    expect(WAKE_BARS).toBe(36)
    expect(1 + WAKE_RISE * wakeEnergy(1e9)).toBeCloseTo(2.6)
  })
  test("energy saturates with speed", () => {
    expect(wakeEnergy(0)).toBe(0)
    expect(wakeEnergy(1)).toBeLessThan(wakeEnergy(4))
    expect(wakeEnergy(4) - wakeEnergy(1)).toBeGreaterThan(wakeEnergy(40) - wakeEnergy(10))
    expect(wakeEnergy(-3)).toBe(wakeEnergy(3))
  })
  test("every bar loses the same fraction per frame, whatever the frame rate", () => {
    expect(wakeDecay(1, 1 / 60) / 1).toBeCloseTo(wakeDecay(0.5, 1 / 60) / 0.5)
    expect(wakeDecay(wakeDecay(1, 1 / 120), 1 / 120)).toBeCloseTo(wakeDecay(1, 1 / 60))
  })
  test("the bars crossed are those whose centres lie between the two places", () => {
    expect(barsCrossed(0, 0.5)).toEqual(Array.from({ length: 18 }, (_, i) => i))
    expect(barsCrossed(0.5, 0)).toEqual(Array.from({ length: 18 }, (_, i) => i))
    expect(barsCrossed(0.3, 0.31)).toEqual([])
  })
})
