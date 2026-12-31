import { expect, test } from "bun:test"
import { computed, ref } from "vue"
import { useChartOverlays } from "../src/components/chartOverlays"

function marks(markers: { at: number; label?: string }[]) {
  return useChartOverlays({
    thresholds: () => [],
    markers: () => markers,
    bands: () => [],
    annotations: () => [],
    view: ref({ start: 0, end: 100 }),
    fullLabels: ref(Array.from({ length: 101 }, (_, i) => String(i))),
    fullCount: ref(101),
    fullSeries: ref([]),
    hidden: ref(new Set()),
    width: ref(400),
    box: ref({ width: 400, height: 200, top: 10, right: 0, bottom: 20, left: 0 }),
    count: ref(101),
    banded: ref(false),
    scale: ref({ min: 0, max: 1 }),
    rightScale: computed(() => null),
  } as never).markerMarks.value
}

test("a marker's line starts under another marker's words", () => {
  const [stopped, near, far] = marks([{ at: 100, label: "Stopped" }, { at: 94 }, { at: 50 }])
  expect(stopped).toMatchObject({ shown: true, flip: true, drop: 0 })
  expect(near.drop).toBeGreaterThan(0)
  expect(far.drop).toBe(0)
})

test("a label dropped for want of room moves no lines", () => {
  const [, hidden, under] = marks([{ at: 10, label: "Started" }, { at: 12, label: "Changed by someone" }, { at: 40 }])
  expect(hidden).toMatchObject({ shown: false })
  expect(hidden.drop).toBeGreaterThan(0)
  expect(under.drop).toBe(0)
})
