import { expect, test } from "bun:test"
import { measuredWindow, rowAt, rowOffsets } from "../src/composables/useVirtualRows"
import { rowWindow } from "../src/components/tableFeatures"

test("rowOffsets adds heights and gaps into row tops", () => {
  expect(rowOffsets([10, 20, 30])).toEqual([0, 10, 30, 60])
  expect(rowOffsets([10, 20], 4)).toEqual([0, 14, 38])
  expect(rowOffsets([])).toEqual([0])
})

test("rowAt finds the row under a point by binary search", () => {
  const offsets = rowOffsets([10, 20, 30, 40])
  expect(rowAt(offsets, 0)).toBe(0)
  expect(rowAt(offsets, 9.9)).toBe(0)
  expect(rowAt(offsets, 10)).toBe(1)
  expect(rowAt(offsets, 59)).toBe(2)
  expect(rowAt(offsets, 60)).toBe(3)
  expect(rowAt(offsets, 1e6)).toBe(3)
  expect(rowAt(offsets, -5)).toBe(0)
  expect(rowAt([0], 10)).toBe(0)
})

test("measuredWindow matches rowWindow when every row is the same height", () => {
  const offsets = rowOffsets(new Array(1000).fill(10))
  for (const top of [0, 500, 4321, 9900, 99999]) {
    expect(measuredWindow(top, 100, offsets, 2)).toEqual(rowWindow(top, 100, 10, 1000, 2))
  }
})

test("measuredWindow windows rows of different heights", () => {
  const heights = Array.from({ length: 100 }, (_, i) => (i % 2 ? 40 : 20))
  const offsets = rowOffsets(heights)
  const found = measuredWindow(300, 100, offsets, 1)
  expect(found.start).toBe(9)
  expect(found.end).toBe(15)
  expect(found.before).toBe(offsets[9])
  expect(found.after).toBe(offsets[100]! - offsets[15]!)
  expect(measuredWindow(0, 100, rowOffsets([]), 2)).toEqual({ start: 0, end: 0, before: 0, after: 0 })
  expect(measuredWindow(0, 500, rowOffsets([10, 10]), 2)).toEqual({ start: 0, end: 2, before: 0, after: 0 })
})

test("measuredWindow leaves the gap beside each spacer out of it", () => {
  const offsets = rowOffsets(new Array(50).fill(20), 4)
  const found = measuredWindow(240, 48, offsets, 0, 4)
  expect(found.start).toBe(10)
  expect(found.before).toBe(10 * 24 - 4)
  expect(found.after).toBe(offsets[50]! - offsets[found.end]! - 4)
})
