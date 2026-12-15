/*
 * LpChart's bars, laid out: every bar an absolute shape, grouped side by side
 * or stacked, free of the component so the layout can be read (and tested)
 * on its own.
 */
import { barPath, plotWidth, xAt, yAt, type Box } from "./chart"
import { clamp } from "../composables/clamp"

export interface ChartBar {
  key: string
  x: number
  y: number
  w: number
  h: number
  color: string
  index: number
  /** Which end of its stack this segment terminates; both when standalone. */
  roundTop: boolean
  roundBottom: boolean
  d: string
}

interface AxisRange {
  min: number
  max: number
}

export interface ChartBarInput<S extends { id: string; color: string; values: readonly (number | null)[] }> {
  /** The visible series, in drawing order. */
  series: readonly S[]
  /** The drawn (animated) copy of each series by id: its values and how far it has arrived. */
  drawn: ReadonlyMap<string, { values: readonly (number | null)[]; enter: number; enters?: readonly number[] }>
  count: number
  box: Box
  stacked: boolean
  /** The left axis, which a stack is measured on. */
  scale: AxisRange
  /** The axis a series is measured on, for grouped bars. */
  scaleOf: (series: S) => AxisRange
  /**
   * The soft style: wider bars (72% of the band, up to 56px a column) rounded
   * at both ends with a large radius, for a chart without axes or grid.
   */
  soft?: boolean
}

/** A bar column's width in its band: the inner width of every column, from the band and the number of series. */
export function barWidth(band: number, stacked: boolean, n: number, soft = false): number {
  if (soft) return Math.min(band * 0.72, stacked ? 56 : 40 * n)
  return Math.min(band * 0.6, stacked ? 46 : 30 * n)
}

/** The corner radius of a bar `w` wide: 4px, or in the soft style about a third of its width (up to 12px). */
export function barRadius(w: number, soft = false): number {
  return soft ? Math.min(12, Math.max(4, w * 0.32)) : 4
}

/**
 * Stand-ins for the slots from `from` on that hold no value: a column the
 * full height of the plot, for "not yet" (the rest of the week).
 */
export function futureSlots(count: number, box: Box, from: number, stacked: boolean, n: number, soft: boolean, filled: ReadonlySet<number>): { key: string; d: string; index: number }[] {
  if (count === 0 || plotWidth(box) <= 0) return []
  const band = plotWidth(box) / count
  const inner = barWidth(band, stacked, n || 1, soft)
  const h = Math.max(0, box.height - box.top - box.bottom)
  const out: { key: string; d: string; index: number }[] = []
  for (let i = Math.max(0, from); i < count; i++) {
    if (filled.has(i)) continue
    const x = xAt(i, count, box, true) - inner / 2
    out.push({ key: `future-${i}`, index: i, d: barPath(x, box.top, inner, h, barRadius(inner, soft), { top: true, bottom: true }) })
  }
  return out
}

/** Every bar as an absolute rect — grouped side by side, or stacked. */
export function layoutBars<S extends { id: string; color: string; values: readonly (number | null)[] }>(input: ChartBarInput<S>): ChartBar[] {
  const { series, drawn: drawnById, count, box, stacked, scale } = input
  if (count === 0 || plotWidth(box) <= 0) return []
  const band = plotWidth(box) / count
  /* Bars read as a series of measurements, not as a filled block: keep real
     ground visible between bands, and cap the width so a 4-point chart doesn't
     turn into slabs. */
  const inner = barWidth(band, stacked, series.length || 1, !!input.soft)
  const n = series.length || 1
  const slot = stacked ? inner : inner / n
  const out: ChartBar[] = []

  const posTop = new Array(count).fill(0)
  const negTop = new Array(count).fill(0)

  series.forEach((s, si) => {
    // Heights from the drawn copy, so bars grow and shrink to their new values;
    // a series just arriving rises from the baseline.
    const drawn = drawnById.get(s.id)
    for (let i = 0; i < count; i++) {
      const raw = drawn ? drawn.values[i] : s.values[i]
      if (raw == null) continue
      // A staggered move carries each column's own arrival; otherwise the series'.
      const v = raw * (drawn?.enters?.[i] ?? drawn?.enter ?? 1)
      const centre = xAt(i, count, box, true)
      const x = stacked ? centre - inner / 2 : centre - inner / 2 + si * slot
      let y: number
      let h: number
      if (stacked) {
        // Each stacked bar starts where the previous one of its sign ended.
        const prev = v >= 0 ? posTop[i] : negTop[i]
        const from = yAt(prev, scale.min, scale.max, box)
        const to = yAt(prev + v, scale.min, scale.max, box)
        y = Math.min(from, to)
        h = Math.abs(to - from)
        if (v >= 0) posTop[i] += v
        else negTop[i] += v
      } else {
        const sc = input.scaleOf(s)
        const top = yAt(v, sc.min, sc.max, box)
        const base = yAt(clamp(0, sc.min, sc.max), sc.min, sc.max, box)
        y = Math.min(top, base)
        h = Math.abs(top - base)
      }
      out.push({
        key: `${s.id}-${i}`,
        x,
        y,
        w: Math.max(1, slot - (stacked ? 0 : 2)),
        h: Math.max(v === 0 ? 0 : 1, h),
        color: s.color,
        index: i,
        /* A standalone bar rounds only the end it grows toward: a negative one
           hangs off the baseline, so its square end is the top. */
        roundTop: stacked || v >= 0 || !!input.soft,
        roundBottom: stacked || v < 0 || !!input.soft,
        d: "",
      })
    }
  })

  /*
   * A stack is one bar cut into pieces, so only its outer ends round. Which
   * piece is outermost isn't known while stacking (it depends on how many
   * series had a value at that index), so the ends are resolved here, once the
   * column is complete: topmost piece rounds its top, bottommost its bottom,
   * everything between stays square and the joins read as one shape.
   */
  if (stacked) {
    const columns = new Map<number, ChartBar[]>()
    for (const b of out) {
      const col = columns.get(b.index) ?? []
      col.push(b)
      columns.set(b.index, col)
    }
    for (const col of columns.values()) {
      const top = Math.min(...col.map((b) => b.y))
      const bottom = Math.max(...col.map((b) => b.y + b.h))
      for (const b of col) {
        b.roundTop = b.y === top
        b.roundBottom = b.y + b.h === bottom
      }
    }
  }

  for (const b of out) {
    b.d = barPath(b.x, b.y, b.w, b.h, barRadius(b.w, !!input.soft), { top: b.roundTop, bottom: b.roundBottom })
  }
  return out
}

/** A column's outline: the box round every bar drawn at slot `index`, or null when none has height. */
export interface ChartColumn {
  left: number
  right: number
  top: number
  bottom: number
}

export function columnOf(bars: readonly ChartBar[], index: number): ChartColumn | null {
  let out: ChartColumn | null = null
  for (const b of bars) {
    if (b.index !== index || b.h <= 0) continue
    if (!out) out = { left: b.x, right: b.x + b.w, top: b.y, bottom: b.y + b.h }
    else {
      out.left = Math.min(out.left, b.x)
      out.right = Math.max(out.right, b.x + b.w)
      out.top = Math.min(out.top, b.y)
      out.bottom = Math.max(out.bottom, b.y + b.h)
    }
  }
  return out
}
