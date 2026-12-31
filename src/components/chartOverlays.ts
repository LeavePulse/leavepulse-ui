import { computed, type Ref } from "vue"
import {
  markerIndex,
  xAt,
  yAt,
  type Box,
  type ChartAnnotation,
  type ChartBand,
  type ChartMarker,
  type ChartThreshold,
} from "./chart"
import { slotOf, type ChartView } from "./chartWindow"

/*
 * LpChart's overlays placed on the plot: thresholds (lines and bands),
 * markers, stretches of the x axis and annotations. Each is resolved against
 * the data as a whole and then laid into the window on show.
 */

/** Width of a card beside a point (the tooltip, an annotation); past it, the card flips to the left. */
export const CHART_CARD_W = 150

interface AxisRange {
  min: number
  max: number
}

export interface ChartOverlayOptions {
  thresholds: () => ChartThreshold[]
  markers: () => ChartMarker[]
  bands: () => ChartBand[]
  annotations: () => ChartAnnotation[]
  view: Ref<ChartView>
  fullLabels: Ref<string[]>
  fullCount: Ref<number>
  fullSeries: Ref<readonly { id: string; axis: "left" | "right"; values: readonly (number | null)[] }[]>
  hidden: Ref<ReadonlySet<string>>
  width: Ref<number>
  box: Ref<Box>
  count: Ref<number>
  banded: Ref<boolean>
  scale: Ref<AxisRange>
  rightScale: Ref<AxisRange | null>
}

/** Room between a marker's line and its label, and between two labels. */
const MARK_GAP = 4
/** A marker label's width at the 11px label size, near enough to keep two apart. */
const labelWidth = (label: string): number => label.length * 6.2
/** Height of the row the marker labels stand in, from the top of the plot. */
const LABEL_ROW = 14
/** A label's colour where the app gave none: the line's own is a hairline's, far too faint for words. */
const LABEL = "var(--color-muted-strong)"

export function useChartOverlays(options: ChartOverlayOptions) {
  const { view, fullLabels, fullCount, fullSeries, hidden, width, box, count, banded, scale, rightScale } = options

  const thresholdMarks = computed(() =>
    options.thresholds().flatMap((t, i) => {
      if (!Number.isFinite(t.value) || width.value <= 0) return []
      const sc = t.axis === "right" && rightScale.value ? rightScale.value : scale.value
      const y = yAt(t.value, sc.min, sc.max, box.value)
      const to = t.to != null && Number.isFinite(t.to) ? yAt(t.to, sc.min, sc.max, box.value) : null
      return [
        {
          key: i,
          y,
          top: to == null ? y : Math.min(y, to),
          height: to == null ? 0 : Math.abs(to - y),
          label: t.label,
          color: t.color ?? "var(--color-line-strong)",
          text: t.color ?? LABEL,
          solid: !!t.solid,
        },
      ]
    }),
  )

  /*
   * Markers close together would print their labels over each other. Each
   * label takes its room in the order the markers are given, so the first
   * keeps its words and a later one that would overlap keeps only its line
   * (its label stays as the line's hover title). A label that would run
   * past the plot's end is drawn to the left of its line instead. A line
   * that would cross another marker's words starts under them.
   */
  const markerMarks = computed(() => {
    const taken: [number, number][] = []
    const end = box.value.width - box.value.right
    const marks = options.markers().flatMap((m, i) => {
      const index = slotOf(view.value, markerIndex(m.at, fullLabels.value, fullCount.value))
      if (index < 0 || width.value <= 0) return []
      const x = xAt(index, count.value, box.value, banded.value)
      let shown = false
      let flip = false
      if (m.label) {
        const w = labelWidth(m.label)
        flip = x + MARK_GAP + w > end
        const span: [number, number] = flip ? [x - MARK_GAP - w, x - MARK_GAP] : [x + MARK_GAP, x + MARK_GAP + w]
        shown = !taken.some(([a, b]) => span[0] < b + MARK_GAP && span[1] > a - MARK_GAP)
        if (shown) taken.push(span)
      }
      return [{ key: i, x, label: m.label, shown, flip, color: m.color ?? "var(--color-line-strong)", text: m.color ?? LABEL }]
    })
    return marks.map((m) => ({ ...m, drop: taken.some(([a, b]) => m.x > a - 1 && m.x < b + 1) ? LABEL_ROW : 0 }))
  })

  /* A source point's x, held to the plot when the window has left it behind. */
  const xOfSource = (source: number): number => {
    if (source < view.value.start) return box.value.left
    if (source > view.value.end) return box.value.width - box.value.right
    return xAt(slotOf(view.value, source), count.value, box.value, banded.value)
  }

  const bandMarks = computed(() =>
    options.bands().flatMap((b, i) => {
      const ends = [markerIndex(b.from, fullLabels.value, fullCount.value), markerIndex(b.to, fullLabels.value, fullCount.value)]
      if (ends.some((end) => end < 0) || width.value <= 0) return []
      const from = Math.min(...ends)
      const to = Math.max(...ends)
      if (to < view.value.start || from > view.value.end) return []
      const x = xOfSource(from)
      return [{ key: i, x, width: xOfSource(to) - x, label: b.label, color: b.color ?? "var(--color-line-strong)", text: b.color ?? LABEL }]
    }),
  )

  const annotationMarks = computed(() =>
    options.annotations().flatMap((a, i) => {
      const source = markerIndex(a.at, fullLabels.value, fullCount.value)
      const slot = slotOf(view.value, source)
      const lead = fullSeries.value.find((s) => !hidden.value.has(s.id) && s.values[source] != null)
      const value = a.value ?? lead?.values[source]
      if (slot < 0 || value == null || width.value <= 0) return []
      const sc = (a.value == null ? lead?.axis : a.axis) === "right" && rightScale.value ? rightScale.value : scale.value
      const x = xAt(slot, count.value, box.value, banded.value)
      return [
        {
          key: i,
          x,
          y: yAt(value, sc.min, sc.max, box.value),
          label: a.label,
          color: a.color ?? "var(--color-ink)",
          anchor: x > box.value.width - CHART_CARD_W ? ("end" as const) : ("start" as const),
        },
      ]
    }),
  )

  return { thresholdMarks, markerMarks, bandMarks, annotationMarks }
}
