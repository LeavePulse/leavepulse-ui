import { expect, test } from "bun:test"
import { measuredWindow, rowAt, rowOffsets, useVirtualRows } from "../src/composables/useVirtualRows"
import { effectScope, ref } from "vue"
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

test("useVirtualRows windows an unloaded tail after the loaded rows and names it", () => {
  const scope = effectScope()
  scope.run(() => {
    const loaded = ref(3)
    const rows = useVirtualRows({ count: loaded, total: 1000, key: (i) => `row-${i}`, rowHeight: 20, list: null })
    expect(rows.size.value).toBe(1000)
    expect(rows.isLoaded(2)).toBe(true)
    expect(rows.isLoaded(3)).toBe(false)
    expect(rows.rowAttrs(1)["data-lp-virtual-row"]).toBe("row-1")
    expect(rows.rowAttrs(5)["data-lp-virtual-row"]).toBe("lp-unloaded-5")
    const end = rows.range.value.end
    expect(rows.unloaded.value).toEqual({ start: 3, end })
    expect(rows.range.value.after).toBe((1000 - end) * 20)
    loaded.value = end
    expect(rows.unloaded.value).toBeNull()
  })
  scope.stop()
})

test("useVirtualRows ignores total while windowing is off", () => {
  const scope = effectScope()
  scope.run(() => {
    const rows = useVirtualRows({ count: 3, total: 1000, key: (i) => `row-${i}`, list: null })
    expect(rows.size.value).toBe(3)
    expect(rows.rows.value).toEqual([0, 1, 2])
    expect(rows.unloaded.value).toBeNull()
  })
  scope.stop()
})
