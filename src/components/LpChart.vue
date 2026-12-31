<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The chart's parts, for its `ui` prop, `lpConfig({ ui: { chart } })` and `[data-part]` CSS. */
export type ChartPart =
  | "root" | "header" | "title" | "subtitle" | "legend" | "legendItem" | "legendLabel" | "plot" | "empty" | "svg"
  | "yLabel" | "xLabel" | "markLabel" | "tooltip" | "tooltipLabel" | "tooltipRow" | "tooltipValue" | "reset"
</script>

<script setup lang="ts">
/*
 * Token-driven SVG chart: line, area and bar off one data shape. No charting
 * dependency — the kit already draws its own SVG (LpUptimeBar, the canvas), and
 * owning the marks is what lets every colour, radius and duration come from the
 * theme rather than a library's own palette.
 *
 * Interaction is a single crosshair that snaps to the nearest point and reports
 * every series at that index at once, so comparing series is one hover, not one
 * hover per line.
 *
 * Bars answer as columns. The hovered column (or the one the arrow keys are on)
 * gets a ring round its whole stack, every other column's colour mixes toward
 * the surface (mixed, not faded: the grid stays hidden behind it), and one card
 * rides beside the column on a spring, on its right when it fits and on its
 * left otherwise. New data moves every segment's height and offset column by
 * column, each a beat after its left neighbour; the same move grows the bars up
 * out of the baseline the first time the chart is seen (see chartMotion).
 * Reduced motion lands all of it at once.
 */
import LpLiveRegion from "./LpLiveRegion.vue"
import { clamp } from "../composables/clamp"
import { computed, nextTick, ref, shallowRef, useId, watch, onMounted } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { usePrefersReducedMotion } from "../composables/useReducedMotion"
import { useReveal } from "../composables/useReveal"
import {
  areaPath,
  linePath,
  normalise,
  plotHeight,
  plotWidth,
  pointCount,
  resolveLabels,
  xAt,
  yAt,
  type ChartAnnotation,
  type ChartBand,
  type ChartMarker,
  type ChartSeries,
  type ChartThreshold,
} from "./chart"
import { columnOf, futureSlots, layoutBars } from "./chartBars"
import { useChartMotion } from "./chartMotion"
import { useChartScales } from "./chartScales"
import ChartDataTable from "./ChartDataTable.vue"
import { chartCsv, chartPng, type ChartExportOptions } from "./chartExport"
import { useChartInteraction, type ChartPointEvent } from "./chartInteraction"
import ChartLegend from "./ChartLegend.vue"
import { useChartOverlays } from "./chartOverlays"
import ChartRangeSelector from "./ChartRangeSelector.vue"
import ChartSkeleton from "./ChartSkeleton.vue"
import ChartTooltip from "./ChartTooltip.vue"
import {
  chartView,
  clampRange,
  sourceOf,
  type ChartDownsample,
  type ChartRange,
} from "./chartWindow"
import LpCollapse from "./LpCollapse.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { useMenuItems } from "./menuItems"
import LpEmptyState from "./LpEmptyState.vue"
import LpSwap from "./LpSwap.vue"
import { sampleValues } from "./chartSkeleton"
import HintSampleTag from "./HintSampleTag.vue"
import { useSample } from "../composables/useSample"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useResizeObserver } from "../composables/useResizeObserver"
import { downloadFile, fileStem, type CsvOptions } from "./exportData"

export interface ChartText {
  [key: string]: string
  empty: string
  /** Read out while `loading`; the placeholder itself is silent. */
  loading: string
  rightAxis: string
  /** Prefix of the keyboard readout, before the point's label. */
  point: string
  /** Header of the label column in a CSV export. */
  xColumn: string
  /** Name of the overview's left edge, for assistive tech. */
  rangeStart: string
  /** Name of the overview's right edge. */
  rangeEnd: string
  /** The button that shows the whole series again. */
  resetZoom: string
}

// Types that live beside the code using them, re-exported so imports from the SFC keep working.
export type { ChartExportOptions } from "./chartExport"
export type { ChartPointEvent } from "./chartInteraction"

const props = withDefaults(
  defineProps<{
    series: ChartSeries[]
    /** Shared x-axis labels; a point's own `x` overrides its slot. */
    labels?: string[]
    type?: "line" | "area" | "bar"
    /** Plot height in px. The width always fills the container. */
    height?: number
    /** Headline above the plot. */
    title?: string
    /** Sub-headline under the title. */
    subtitle?: string
    /** Curve tension for line/area. 0 = straight polyline, 1 = fully smooth. */
    smooth?: number
    /** Draw a dot at every point rather than only the hovered one. */
    showPoints?: boolean
    showGrid?: boolean
    showXAxis?: boolean
    showYAxis?: boolean
    /** Legend also toggles series visibility on click. */
    showLegend?: boolean
    /** Roughly how many y ticks to aim for; bounds are rounded to fit. */
    yTicks?: number
    /** Force the y-axis to include 0 (bars always do). */
    includeZero?: boolean
    /** Appended to values in ticks and the tooltip, e.g. "%" or " ms". */
    unit?: string
    /** Unit for series on the right axis. Falls back to `unit`. */
    rightUnit?: string
    /** Custom value formatter; overrides the compact 1.2k default. */
    formatValue?: (v: number) => string
    /** Formatter for the right axis. Falls back to `formatValue`. */
    formatRightValue?: (v: number) => string
    /** Stack bars instead of grouping them side by side. */
    stacked?: boolean
    /**
     * How bars are drawn. `default`: 4px corners on the end they grow toward,
     * over the grid and axes. `soft`: wider bars rounded at both ends with a
     * large radius, no grid and no y axis (the x labels stay): a week of
     * activity read at a glance, the value in the tooltip. Pair it with
     * `future` and a `thresholds` target line.
     */
    barStyle?: "default" | "soft"
    /**
     * The slot from which the series is "not yet" (today's index + 1 in a
     * week): bars there are hatched, and a slot with no value shows a hatched
     * column the height of the plot, so the week's shape is visible before it
     * is lived. Forecast values put in those slots are drawn hatched at their
     * height.
     */
    future?: number
    /** Grow the marks in on mount and on data change. */
    animate?: boolean
    /** Shown when every series is empty. */
    emptyLabel?: string
    /** Second line of the empty state: why it is empty, what period it covers. */
    emptyDescription?: string
    /** Icon of the empty state. The `empty` slot puts an action under it ("Show 90 days"). */
    emptyIcon?: string
    /**
     * Inside a `v-hint` element with nothing to draw, a tour step on that hint
     * draws made-up data here instead of the empty state, tagged "Example".
     * Off: the empty state shows on the tour too.
     */
    sample?: boolean
    /**
     * The series are on their way. The plot keeps its `height` and draws a
     * pulsing stand-in of the chart's own type in the area the marks will take
     * (bars for `bar`, a line for line/area, tick stubs where the axes are), so
     * a dashboard does not jump from an empty box to a filled one.
     */
    loading?: boolean
    /** Reference lines and bands (SLOs, budgets, alert levels). */
    thresholds?: ChartThreshold[]
    /**
     * Vertical markers at x positions (deploys, incidents). Where two labels
     * would overlap, the one earlier in the array keeps its words and the
     * later shows its line, with the label on hover: put the ones that matter
     * most first.
     */
    markers?: ChartMarker[]
    /** Stretches of the x axis, drawn under the data (maintenance, incidents). */
    bands?: ChartBand[]
    /** Notes pinned to single readings. */
    annotations?: ChartAnnotation[]
    /**
     * The window of the data on show, by point index (`v-model:range`). Unset
     * and null are the whole series. Exports and `dataTable` always hold all of it.
     */
    range?: ChartRange | null
    /** The overview under the plot, for moving and resizing the window. */
    rangeSelector?: boolean
    /**
     * Zoom on the plot: drag across it, Ctrl+wheel or pinch, the + and - keys.
     * Double click, 0 or the reset button show the whole series.
     */
    zoomable?: boolean
    /**
     * Thin a series longer than the plot is wide, for line and area charts.
     * `minmax` keeps each bucket's extremes, so a one-point spike survives;
     * `lttb` keeps the shape of a smooth curve and can lose one. Off by default.
     * Curves are drawn straight while thinned: `smooth` would overshoot.
     */
    downsample?: ChartDownsample | false
    /** Points to thin to. Defaults to one a pixel of the chart's width. */
    maxPoints?: number
    /**
     * Charts of one group mark the same x label on hover. Matched by label, so
     * they may hold different windows of the same timeline.
     */
    syncGroup?: string
    /** Accessible name for the plot. Defaults to a generated summary. */
    ariaLabel?: string
    /** Render the data as a visually hidden table for screen readers. */
    dataTable?: boolean
    /** Text overrides (`labels` is taken by the x axis). */
    text?: Partial<ChartText>
    /**
     * Right-click menu for a point, built from whatever was hit. Return [] to
     * leave the browser's own menu alone for that point. Which actions a point
     * offers is an application question — "compare with last week", "open the
     * incident", "copy value" — so the chart supplies the context and the
     * caller supplies the items.
     */
    menuItems?: (point: ChartPointEvent) => ContextMenuItemDef[]
    /**
     * The chart's own items before `menuItems`: Copy value (the point under
     * the pointer, or the one the arrow keys are on), Export PNG, Export CSV.
     * Default on; false keeps only the app's.
     */
    menu?: boolean
    /**
     * Classes per part: root, header (title, subtitle and #actions), title,
     * subtitle, legend, legendItem (a series' toggle), legendLabel (its name),
     * plot (the framed drawing area), empty (the no-data state), svg, yLabel
     * and xLabel (the axes' tick labels), markLabel (a threshold's, marker's or
     * annotation's text), tooltip, tooltipLabel, tooltipRow, tooltipValue,
     * reset (the reset-zoom button).
     */
    ui?: UiOverrides<ChartPart>
  }>(),
  {
    type: "line",
    height: 240,
    smooth: 0.9,
    showGrid: true,
    showXAxis: true,
    showYAxis: true,
    showLegend: true,
    yTicks: 4,
    animate: true,
    thresholds: () => [],
    markers: () => [],
    bands: () => [],
    annotations: () => [],
    range: undefined,
    dataTable: false,
    sample: true,
    menu: true,
  },
)
// The kit's shared copy and the wording of the chart's own menu items (scope "menu").
const menuText = useMenuItems()

const strings = useLabels<ChartText>(
  "chart",
  {
    empty: "No data",
    loading: "Loading",
    rightAxis: "Measured on the right axis",
    point: "Point",
    xColumn: "Label",
    rangeStart: "Start of the range",
    rangeEnd: "End of the range",
    resetZoom: "Show all",
  },
  () => props.text,
)

const emit = defineEmits<{
  /** Click on a point/bar. */
  (e: "pointClick", payload: ChartPointEvent): void
  /** Right-click on a point/bar, fired before `menuItems` is consulted. */
  (e: "pointContextMenu", payload: ChartPointEvent): void
  /** The window moved; null is the whole series. */
  (e: "update:range", range: ChartRange | null): void
}>()

// ── size ───────────────────────────────────────
// Width comes from the DOM, so it is 0 during SSR and the first tick; the marks
// simply have nothing to draw until the observer reports a real box.
const root = ref<HTMLElement | null>(null)
const width = ref(0)

/*
 * The wipe waits for the chart to be scrolled to. A chart is tall, so it is the
 * component most likely to mount below the fold — on a dashboard it is normal
 * for every one but the first to have finished wiping before it is ever looked
 * at. `revealed` gates the SMIL animation the same way `animate` does, so the
 * two combine into one question: should this draw itself right now?
 */
const { el: revealAnchor, revealed } = useReveal({ immediate: () => !props.animate })
// SMIL ignores the reduced-motion media query, so the wipe is skipped here.
const reduced = usePrefersReducedMotion()
const still = computed(() => !props.animate || reduced.value)
/* Bars grow up out of the baseline instead (see chartMotion), so they skip the wipe. */
const wipes = computed(() => !still.value && props.type !== "bar")
const drawing = computed(() => wipes.value && revealed.value)

onMounted(() => {
  // One element, two observers: hand the composable the same node rather than
  // wrapping the chart in a spare div just to carry a second ref.
  revealAnchor.value = root.value
})
useResizeObserver(root, (entry, el) => (width.value = entry ? entry.contentRect.width : el.clientWidth), {
  immediate: true,
})

// ── data ───────────────────────────────────────
const hidden = ref(new Set<string>())

const toggleSeries = (id: string) => {
  const next = new Set(hidden.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  // Never hide the last visible series — an empty plot reads as broken.
  if (allSeries.value.some((s) => !next.has(s.id))) hidden.value = next
}

const SAMPLE_POINTS = 12
const sampling = useSample(
  root,
  () => !props.loading && !props.series.some((s) => s.data.some((v) => v != null)),
  () => props.sample,
)
// The sample keeps the series' own names, colours and axes; only the values are made up.
const source = computed<ChartSeries[]>(() => {
  if (!sampling.value) return props.series
  const count = props.labels?.length || SAMPLE_POINTS
  const series = props.series.length ? props.series : [{ name: "", data: [] }]
  return series.map((s, i) => ({ ...s, data: sampleValues(count, i) }))
})

// Identity is position plus name, so two series sharing a name stay separate.
const fullSeries = computed(() =>
  normalise(source.value).map((s, i) => ({ ...s, id: `${i}:${s.name}` })),
)
const fullCount = computed(() => pointCount(fullSeries.value))
const fullLabels = computed(() => resolveLabels(source.value, props.labels, fullCount.value))

/*
 * The window and the thinning sit between the data and everything drawn. Past
 * this point a mark's index is a slot of `view`; `sourceOf` and `slotOf` cross
 * back to the data. Slots follow the chart's own width and not the plot's: the
 * plot's gutters come from the scale, which comes from these very values.
 */
const ownRange = shallowRef<ChartRange | null>(null)
const range = computed(() => clampRange(props.range === undefined ? ownRange.value : props.range, fullCount.value))

const view = computed(() =>
  chartView(
    fullSeries.value.map((s) => s.values),
    fullCount.value,
    range.value,
    props.type === "bar" ? false : props.downsample,
    props.maxPoints ?? Math.floor(width.value),
  ),
)
const narrowed = computed(() => range.value !== null || view.value.indices !== null)

/* What the chart works from: the same objects as the data when nothing narrows it. */
const allSeries = computed(() =>
  narrowed.value ? fullSeries.value.map((s, i) => ({ ...s, values: view.value.values[i] })) : fullSeries.value,
)

function setRange(next: ChartRange | null) {
  ownRange.value = next
  emit("update:range", next)
}

/*
 * A zoom follows the hand, so it lands at once: easing would slide the curve
 * under the pointer. The flag only has to cover the watchers of this flush.
 */
let rangeMoving = false
watch(
  () => `${range.value?.start}:${range.value?.end}`,
  () => {
    rangeMoving = true
    void nextTick(() => (rangeMoving = false))
  },
  { flush: "sync" },
)
const visible = computed(() => allSeries.value.filter((s) => !hidden.value.has(s.id)))

// A series asked to start hidden is hidden once, when it first appears: the
// legend owns it from then on, and a data refresh must not switch it back off.
// That state lives as long as the series does: one that goes away takes it
// along, so a new series in its place starts from its own `hidden`. An empty
// list is data still on its way, not every series removed.
const seeded = new Set<string>()
watch(
  () => props.series.map((s, i) => [`${i}:${s.name}`, !!s.hidden] as const),
  (entries) => {
    if (!entries.length) return
    const ids = new Set<string>(entries.map(([id]) => id))
    for (const id of seeded) if (!ids.has(id)) seeded.delete(id)
    const kept = [...hidden.value].filter((id) => ids.has(id))
    const next = new Set(kept)
    for (const [id, off] of entries) {
      if (seeded.has(id)) continue
      seeded.add(id)
      if (off) next.add(id)
    }
    const allowed = next.size < entries.length ? next : new Set(kept)
    if (allowed.size !== hidden.value.size || [...allowed].some((id) => !hidden.value.has(id))) hidden.value = allowed
  },
  { immediate: true },
)

// ── motion (see chartMotion) ───────────────────
const svgEl = ref<SVGSVGElement | null>(null)
const count = computed(() => pointCount(allSeries.value))
const { settle, presenceOf, drawnSeries, drawnById } = useChartMotion({
  animate: () => props.animate,
  moving: () => rangeMoving,
  onScreen: () => revealed.value && !!svgEl.value,
  allSeries,
  hidden,
  count,
  stagger: () => props.type === "bar",
  waiting: () => !still.value && !(revealed.value && !!svgEl.value),
  scope: () => root.value,
})

const labels = computed(() =>
  narrowed.value
    ? Array.from({ length: count.value }, (_, slot) => fullLabels.value[sourceOf(view.value, slot)] ?? "")
    : fullLabels.value,
)
/* A series may draw itself another way than the chart (a combo of bars and a line). */
const kindOf = (s: { type?: "line" | "area" | "bar" }) => s.type ?? props.type
const banded = computed(() => props.type === "bar" || allSeries.value.some((s) => kindOf(s) === "bar"))

// The whole data, not the window: a gap zoomed into is a gap, not an empty chart.
const hasData = computed(() =>
  fullSeries.value.some((s) => s.values.some((v) => v != null)),
)

/* Data to interact with: present, and not about to be replaced by the load in
   flight (whose placeholder is what is on screen). */
const ready = computed(() => hasData.value && !props.loading)

/* Which of the three things the plot area holds; the key of its swap. */
const plotState = computed(() => (props.loading ? "loading" : hasData.value ? "plot" : "empty"))

// ── loading placeholder ─────────────────────────
// As many bars as the chart will have, when that is already known (labels
// usually are); see ChartSkeleton.
const skeletonPoints = computed(() => Math.max(count.value, props.labels?.length ?? 0))

// ── axes and frame (see chartScales) ───────────
/* The soft bar style draws no y axis and no grid, whatever the two switches say. */
const soft = computed(() => props.barStyle === "soft")
const gridOn = computed(() => props.showGrid && !soft.value)
const scaleProps = new Proxy(props, {
  get: (target, key) => (key === "showYAxis" ? target.showYAxis && !soft.value : Reflect.get(target, key)),
})
const { hasRightAxis, scale, rightScale, fmtSeries, scaleOf, box, geo, geoOf, gridLines, xLabels } = useChartScales(scaleProps, {
  allSeries,
  visible,
  count,
  hasData,
  labels,
  width,
  banded,
  settle,
})

// ── marks ──────────────────────────────────────
const baseY = computed(() =>
  yAt(
    clamp(0, scale.value.min, scale.value.max),
    scale.value.min,
    scale.value.max,
    box.value,
  ),
)

/*
 * Hidden series are still drawn — off the bottom of the plot and transparent.
 * Dropping them from the list instead makes the legend feel like a switch that
 * deletes a reading: the curve is simply not there on the next frame, while the
 * axis it was scaled against slides to a new range behind it. Kept in the list,
 * it falls out of the plot while the remaining series keep their place, which is
 * what "stop showing this one" should look like.
 */
const curve = computed(() => (view.value.indices ? 0 : props.smooth))

const lines = computed(() =>
  drawnSeries.value.map((s) => {
    const g = geoOf(s)
    // A series leaving the data collapses exactly as one being hidden does.
    const p = presenceOf(s.id) * s.enter
    // Values pulled toward the axis floor, so the curve flattens into it. A
    // staggered move (a line in a bar chart) carries each point's own arrival.
    const base = clamp(0, g.min, g.max)
    const at = (j: number) => (s.enters ? presenceOf(s.id) * (s.enters[j] ?? s.enter) : p)
    const values =
      p === 1 && !s.enters ? s.values : s.values.map((v, j) => (v == null ? null : base + (v - base) * at(j)))
    return {
      ...s,
      values,
      d: linePath(values, g, curve.value),
      kind: kindOf(s),
      fill: kindOf(s) === "area" ? areaPath(values, g, curve.value) : "",
      /* A dashed series is a reference level (a budget, a target), not a
         measurement — dotting it implies readings that aren't there. */
      points: props.showPoints && !s.dashed,
      scale: scaleOf(s),
      /* Fades only at the end of the collapse: going transparent while it is
         still visibly moving loses the travel that explains what happened. */
      alpha: Math.min(1, p * 3),
    }
  }),
)

/** Every bar as an absolute rect — grouped side by side, or stacked (see chartBars). */
const bars = computed(() =>
  visible.value.some((s) => kindOf(s) === "bar")
    ? layoutBars({
        series: visible.value.filter((s) => kindOf(s) === "bar"),
        drawn: drawnById.value,
        count: count.value,
        box: box.value,
        stacked: !!props.stacked,
        scale: scale.value,
        scaleOf,
        soft: soft.value,
      })
    : [],
)

/* A point's own `color`, read back through the window to the data it came from. */
function pointColor(seriesIndex: number, slot: number): string | undefined {
  const d = source.value[seriesIndex]?.data[sourceOf(view.value, slot)]
  return d != null && typeof d === "object" ? d.color : undefined
}
const coloredBars = computed(() =>
  bars.value.map((b) => {
    const own = pointColor(parseInt(b.key, 10), b.index)
    return own ? { ...b, color: own } : b
  }),
)

/* Slots from `future` on: which of them hold a bar, and stand-ins for those that do not. */
const isFuture = (index: number) => props.future != null && index >= props.future
const barSeriesColors = computed(() => [...new Set(visible.value.filter((s) => kindOf(s) === "bar").map((s) => s.color))])
const hatchOf = (color: string) => `${clipId}-hatch-${Math.max(0, barSeriesColors.value.indexOf(color))}`
const futureColumns = computed(() =>
  props.future == null || !banded.value
    ? []
    : futureSlots(
        count.value,
        box.value,
        props.future,
        !!props.stacked,
        visible.value.filter((s) => kindOf(s) === "bar").length,
        soft.value,
        new Set(bars.value.filter((b) => b.h > 0).map((b) => b.index)),
      ),
)

// ── hover, zoom and keys (see chartInteraction) ──
const {
  active,
  keyboard: keyboardActive,
  crosshair,
  selectionBox,
  menuEntries,
  activeX,
  activePoints,
  tooltipRows,
  tooltipTarget,
  summary,
  readout,
  onPointerDown,
  onMove,
  onWheel,
  onLeave,
  onClick,
  onContextMenu,
  onPlotContextMenu,
  onKeydown,
  onBlur,
  resetZoom,
} = useChartInteraction({
  zoomable: () => !!props.zoomable,
  syncGroup: () => props.syncGroup,
  menuItems: () => props.menuItems,
  ownItems: (point, readout) => {
    if (!props.menu || !hasData.value) return []
    const t = menuText.labels.value
    return [
      ...(point ? [menuText.copyItem(readout, t.copyValue)] : []),
      { label: t.exportPng, icon: "lucide:file-image", onSelect: () => void exportPng() },
      { label: t.exportCsv, icon: "lucide:file-spreadsheet", onSelect: () => void exportCsv() },
    ]
  },
  ariaLabel: () => props.ariaLabel,
  title: () => props.title,
  pointLabel: () => strings.value.point,
  onPointClick: (point) => emit("pointClick", point),
  onPointContextMenu: (point) => emit("pointContextMenu", point),
  setRange,
  view,
  range,
  fullLabels,
  fullCount,
  labels,
  allSeries,
  visible,
  count,
  box,
  geo,
  banded,
  ready,
  drawnById,
  scaleOf,
  fmtSeries,
  columnAt: (slot) => columnOf(bars.value, slot),
})

/*
 * The column under the pointer or the arrow keys, as one box: the ring is drawn
 * round it and the tooltip rides beside it. A peer's hover (syncGroup) marks
 * only the label, not the ring: that column is being read elsewhere.
 */
const activeColumn = computed(() => (active.value >= 0 ? columnOf(bars.value, active.value) : null))
const RING_GAP = 3
/* The rest mix toward the surface rather than fade: a faded bar lets the
   gridlines through and reads as a different, lighter series. */
const barFill = (b: { color: string; index: number }) =>
  active.value < 0 || active.value === b.index || !activeColumn.value
    ? b.color
    : `color-mix(in oklab, ${b.color} 35%, var(--color-surface))`
/* The card's spring over bars: firm enough to read as moving to the column, not chasing the pointer. */
const COLUMN_SPRING = { stiffness: 380, damping: 34 }

// ── animation ──────────────────────────────────
// One clip rect wipes across the plot; re-keyed when the chart changes KIND so
// a line turned into bars is drawn in afresh rather than snapping.
const revealKey = shallowRef(0)
/* Only the type: new values, a new point count and series coming or going all
   morph (see `drawnSeries`), and a polled dashboard refreshing its numbers
   must not re-wipe on every tick. */
watch(
  () => props.type,
  () => {
    revealKey.value++
  },
)

const clipId = `lp-chart-${useId()}`

/*
 * The gradient id for a series, with the series NAME reduced to id-safe
 * characters.
 *
 * A name is a label — "used %", "in eth0", "read sda" — and putting it verbatim
 * into an id produced `url(#lp-chart-x-g-used %)`, which is not a valid
 * reference: the browser fails to resolve it and falls back to painting the
 * shape black. The gradient was there, correct, and simply never reached, so an
 * area chart of any series whose name held a space or a percent sign rendered
 * as a solid black block under its line — while "cpu" and "memory" on the same
 * page kept their colour, which is what made it look like a data problem rather
 * than an escaping one.
 *
 * Index-suffixed so two names that differ only in punctuation ("in eth0" and
 * "in-eth0") cannot collapse onto one id and share a colour.
 */
const gradientId = (name: string, index: number) =>
  `${clipId}-g-${index}-${name.replace(/[^a-zA-Z0-9_-]/g, "-")}`

// ── overlays (see chartOverlays) ───────────────
const { thresholdMarks, markerMarks, bandMarks, annotationMarks } = useChartOverlays({
  thresholds: () => props.thresholds,
  markers: () => props.markers,
  bands: () => props.bands,
  annotations: () => props.annotations,
  view,
  fullLabels,
  fullCount,
  fullSeries,
  hidden,
  width,
  box,
  count,
  banded,
  scale,
  rightScale,
})

// ── export (see chartExport) ───────────────────
function exportCsv(options: ChartExportOptions & CsvOptions = {}): string {
  const csv = chartCsv({ labels: fullLabels.value, series: fullSeries.value, xColumn: strings.value.xColumn }, options)
  if (options.download !== false) {
    downloadFile(`${fileStem(options.filename ?? props.title, "chart")}.csv`, csv, "text/csv;charset=utf-8", svgEl.value?.ownerDocument)
  }
  return csv
}

async function exportPng(options: ChartExportOptions & { scale?: number; background?: string } = {}): Promise<Blob | null> {
  const svg = svgEl.value
  if (!svg) return null
  const legend = props.showLegend && allSeries.value.length > 1 ? visible.value : []
  const blob = await chartPng({ svg, root: root.value, title: props.title, legend }, options)
  if (options.download !== false) downloadFile(`${fileStem(options.filename ?? props.title, "chart")}.png`, blob, undefined, svgEl.value?.ownerDocument)
  return blob
}

defineExpose({ exportCsv, exportPng })

// How the grid and the axis labels come and go: they stay drawn and fade, as
// SVG content cannot fold. Written out whole so the app's Tailwind sees it.
const FADE = "transition-opacity duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"

// The chart fills its container's width and sets its own gap between plot and legend — both are layout decisions the page makes, not the chart.
const ui = useUi<ChartPart>(
  "chart",
  () => ({
    root: "flex w-full flex-col gap-3",
    header: "flex items-start justify-between gap-3",
    title: "text-sm font-medium text-ink",
    subtitle: "text-xs text-muted",
    legend: "",
    legendItem: "",
    legendLabel: "",
    plot: "group/plot relative rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring",
    empty: "justify-center rounded-control border border-dashed border-line py-0",
    svg: "block overflow-visible touch-none select-none",
    yLabel: "fill-[var(--color-muted)] text-[10px] tabular-nums",
    xLabel: "fill-[var(--color-muted)] text-[10px]",
    // The halo keeps the words readable over the curves and grid they sit on.
    markLabel: "text-[11px] font-medium [paint-order:stroke] stroke-surface [stroke-width:3px] [stroke-linejoin:round]",
    tooltip: "",
    tooltipLabel: "",
    tooltipRow: "",
    tooltipValue: "",
    reset: "absolute right-1 top-1 rounded-inner bg-surface-raised px-2 py-0.5 text-[11px] text-muted-strong outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="root"
    :class="[rootClass, sampling && 'relative']"
    :inert="sampling || undefined"
    v-bind="rest"
    data-lp-chart
    data-part="root">
    <HintSampleTag v-if="sampling" />
    <div v-if="title || subtitle || $slots.actions" :class="ui.header" data-part="header">
      <div class="flex flex-col gap-0.5">
        <span v-if="title" :class="ui.title" data-part="title">{{ title }}</span>
        <span v-if="subtitle" :class="ui.subtitle" data-part="subtitle">{{ subtitle }}</span>
      </div>
      <slot name="actions" />
    </div>

    <!-- The root's gap below the legend folds with it (pulled back by the
         negative margin), so the plot glides up instead of jumping at the end. -->
    <LpCollapse :open="showLegend && allSeries.length > 1" class="-mb-3">
      <div class="pb-3">
        <ChartLegend
          :series="allSeries"
          :hidden="hidden"
          :right-axis="hasRightAxis"
          :right-axis-label="strings.rightAxis"
          :ui="ui"
          @toggle="toggleSeries"
        />
      </div>
    </LpCollapse>

    <!-- `always` keeps reka mounted while the items are still being resolved
         from the click that opens the menu. -->
    <LpContextMenu :items="menuEntries" :always="menu || !!menuItems">
      <!-- `group/plot` + data-state lets the tooltip hide itself while the
           context menu is up: the two would otherwise stack on the same point. -->
      <div
        :class="ui.plot"
        data-part="plot"
        :style="{ height: `${height}px` }"
        :tabindex="ready ? 0 : undefined"
        :role="ready ? 'group' : undefined"
        aria-roledescription="chart"
        :aria-label="ready ? summary : undefined"
        :aria-busy="loading || undefined"
        @keydown="onKeydown"
        @blur="onBlur"
        @contextmenu="onPlotContextMenu"
      >
        <!-- Placeholder, empty state and plot each fill the same fixed height,
             so the swap only fades and rises; nothing around the chart moves. -->
        <LpSwap :swap-key="plotState">
        <ChartSkeleton
          v-if="loading"
          :type="type"
          :height="height"
          :points="skeletonPoints"
          :y-ticks="yTicks"
          :show-grid="gridOn"
          :show-x-axis="showXAxis"
          :show-y-axis="showYAxis && !soft"
          :loading-label="strings.loading"
        />

        <LpEmptyState
          v-else-if="!hasData"
          compact
          :icon="emptyIcon ?? 'lucide:chart-no-axes-column'"
          :title="emptyLabel ?? strings.empty"
          :description="emptyDescription"
          :class="ui.empty"
          data-part="empty"
          :style="{ height: `${height}px` }"
        >
          <template v-if="$slots.empty" #default><slot name="empty" /></template>
        </LpEmptyState>

        <svg
          v-else-if="width > 0"
          ref="svgEl"
          :width="width"
          :height="height"
          :class="ui.svg"
          data-part="svg"
          aria-hidden="true"
          @pointerdown="onPointerDown"
          @pointermove="onMove"
          @pointerleave="onLeave"
          @click="onClick"
          @dblclick="zoomable && resetZoom()"
          @wheel="onWheel"
          @contextmenu="onContextMenu"
        >
          <defs>
            <linearGradient
              v-for="(s, i) in lines"
              :id="gradientId(s.name, i)"
              :key="s.key"
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" :stop-color="s.color" stop-opacity="0.28" />
              <stop offset="100%" :stop-color="s.color" stop-opacity="0.02" />
            </linearGradient>
            <!-- Future slots: diagonal hatching, one pattern per bar colour, and a neutral one for empty slots. -->
            <pattern
              v-for="(c, ci) in barSeriesColors"
              :id="`${clipId}-hatch-${ci}`"
              :key="`hatch-${ci}`"
              patternUnits="userSpaceOnUse"
              width="7"
              height="7"
              patternTransform="rotate(45)"
            >
              <rect width="7" height="7" :style="{ fill: `color-mix(in srgb, ${c} 14%, transparent)` }" />
              <line x1="0" y1="0" x2="0" y2="7" :style="{ stroke: `color-mix(in srgb, ${c} 55%, transparent)` }" stroke-width="2.5" />
            </pattern>
            <pattern
              :id="`${clipId}-hatch-empty`"
              patternUnits="userSpaceOnUse"
              width="7"
              height="7"
              patternTransform="rotate(45)"
            >
              <rect width="7" height="7" style="fill: color-mix(in srgb, var(--color-ink) 3%, transparent)" />
              <line x1="0" y1="0" x2="0" y2="7" stroke="var(--color-line-strong)" stroke-width="2" />
            </pattern>
            <clipPath :id="`${clipId}-reveal`">
              <!-- Closed while the chart is still waiting to be scrolled to.
                   Once it is seen the rect itself is open and only the wipe
                   over it is SMIL's, so a copy of the chart (a snapshot, an
                   exported DOM) has its marks without replaying anything. -->
              <rect
                :key="revealKey"
                :x="box.left"
                :y="0"
                :height="height"
                :width="wipes && !revealed ? 0 : plotWidth(box)"
              >
                <!-- keySplines is --ease-travel written out: SMIL cannot read a
                     CSS custom property, so the curve is duplicated here. Change
                     one and change the other. -->
                <animate
                  v-if="drawing"
                  attributeName="width"
                  :from="0"
                  :to="plotWidth(box)"
                  dur="0.95s"
                  calcMode="spline"
                  keySplines="0.2 0.25 0.5 0.85"
                  keyTimes="0;1"
                />
              </rect>
            </clipPath>
          </defs>

          <!-- grid + y ticks -->
          <!-- Grid and axis labels stay drawn and fade when switched off or on. -->
          <g>
            <template v-for="g in gridLines" :key="g.key">
              <line
                :class="[FADE, gridOn ? '' : 'opacity-0']"
                :x1="box.left"
                :x2="box.width - box.right"
                :y1="g.y"
                :y2="g.y"
                stroke="var(--color-line)"
                stroke-width="1"
                />
              <text
                :x="box.left - 8"
                :y="g.y"
                text-anchor="end"
                dominant-baseline="middle"
                :class="[ui.yLabel, FADE, showYAxis && !soft ? '' : 'opacity-0']"
                data-part="yLabel"
              >
                {{ g.label }}
              </text>
              <text
                v-if="g.rightLabel"
                :x="box.width - box.right + 8"
                :y="g.y"
                text-anchor="start"
                dominant-baseline="middle"
                :class="[ui.yLabel, FADE, showYAxis && !soft ? '' : 'opacity-0']"
                data-part="yLabel"
              >
                {{ g.rightLabel }}
              </text>
            </template>
          </g>

          <!-- zero line, when the axis crosses it -->
          <line
            v-if="scale.min < 0 && scale.max > 0"
            :x1="box.left"
            :x2="box.width - box.right"
            :y1="baseY"
            :y2="baseY"
            stroke="var(--color-line-strong)"
            stroke-width="1"
          />

          <!-- hovered band highlight, where no bar answers for the column; the
               soft style has none (an empty slot there is "not yet", not a reading) -->
          <rect
            v-if="active >= 0 && banded && !activeColumn && !soft"
            class="lp-chart-band"
            rx="6"
            :x="activeX - plotWidth(box) / count / 2"
            :y="box.top"
            :width="plotWidth(box) / count"
            :height="plotHeight(box)"
            fill="var(--color-surface-soft)"
            opacity="0.5"
          />

          <!-- stretches of the x axis sit under the data -->
          <g v-for="b in bandMarks" :key="`x-band-${b.key}`">
            <rect :x="b.x" :y="box.top" :width="b.width" :height="plotHeight(box)" :fill="b.color" opacity="0.1" />
            <text v-if="b.label" :x="b.x + 4" :y="box.top + 9" :class="ui.markLabel" data-part="markLabel" :fill="b.text">{{ b.label }}</text>
          </g>

          <!-- threshold bands sit under the data -->
          <rect
            v-for="t in thresholdMarks.filter((m) => m.height > 0)"
            :key="`band-${t.key}`"
            :x="box.left"
            :y="t.top"
            :width="plotWidth(box)"
            :height="t.height"
            :fill="t.color"
            opacity="0.08"
          />

          <g :clip-path="`url(#${clipId}-reveal)`" class="lp-chart-reveal">
            <!-- the slots still to come, under the bars -->
            <path
              v-for="f in futureColumns"
              :key="f.key"
              :d="f.d"
              :fill="`url(#${clipId}-hatch-empty)`"
              data-lp-chart-future
              :data-column="f.index"
            />
            <!-- bars: paths, so a stack rounds as one shape (see barPath) -->
            <path
              v-for="b in coloredBars"
              :key="b.key"
              :d="b.d"
              class="lp-chart-bar"
              :class="soft ? 'lp-chart-bar-soft' : ''"
              data-lp-chart-bar
              :data-column="b.index"
              :data-future="isFuture(b.index) || undefined"
              :data-dim="soft && activeColumn && active !== b.index ? '' : undefined"
              :data-lifted="soft && active === b.index ? '' : undefined"
              :fill="b.color"
              :style="{ fill: isFuture(b.index) ? `url(#${hatchOf(b.color)})` : soft ? b.color : barFill(b) }"
            />
            <rect
              v-if="activeColumn && (!soft || keyboardActive)"
              data-lp-chart-ring
              :x="activeColumn.left - RING_GAP"
              :y="activeColumn.top - RING_GAP"
              :width="activeColumn.right - activeColumn.left + RING_GAP * 2"
              :height="activeColumn.bottom - activeColumn.top + RING_GAP * 2"
              :rx="(soft ? Math.min(12, Math.max(4, (activeColumn.right - activeColumn.left) * 0.32)) : 4) + RING_GAP"
              fill="none"
              stroke="var(--color-ink)"
              stroke-opacity="0.55"
              stroke-width="1.5"
            />

            <!-- one group per series, so hiding one drops only that curve -->
            <g v-for="(s, i) in lines" :key="`s-${s.key}`" :style="{ opacity: s.alpha }">
              <path
                v-show="s.kind === 'area'"
                :d="s.fill"
                :fill="`url(#${gradientId(s.name, i)})`"
              />
              <path
                v-show="s.kind !== 'bar'"
                :d="s.d"
                fill="none"
                :stroke="s.color"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                :stroke-dasharray="s.dashed ? '5 4' : undefined"
              />
              <template v-if="s.kind !== 'bar' && s.points">
                <circle
                  v-for="(v, j) in s.values"
                  v-show="v != null"
                  :key="j"
                  :cx="xAt(j, count, box, banded)"
                  :cy="v == null ? 0 : yAt(v, s.scale.min, s.scale.max, box)"
                  r="2.5"
                  :fill="s.color"
                />
              </template>
            </g>
          </g>

          <!-- threshold lines and markers sit over the data, under the crosshair -->
          <g v-for="t in thresholdMarks" :key="`t-${t.key}`">
            <line
              :x1="box.left"
              :x2="box.width - box.right"
              :y1="t.y"
              :y2="t.y"
              :stroke="t.color"
              stroke-width="1"
              :stroke-dasharray="t.solid ? undefined : '4 3'"
            />
            <text
              v-if="t.label"
              :x="box.width - box.right - 4"
              :y="t.top - 4"
              text-anchor="end"
              :class="ui.markLabel"
              data-part="markLabel"
              :fill="t.text"
            >
              {{ t.label }}
            </text>
          </g>
          <g v-for="m in markerMarks" :key="`m-${m.key}`" data-part-marker>
            <title v-if="m.label">{{ m.label }}</title>
            <line
              :x1="m.x"
              :x2="m.x"
              :y1="box.top + m.drop"
              :y2="box.top + plotHeight(box)"
              :stroke="m.color"
              stroke-width="1"
              stroke-dasharray="2 3"
            />
            <text
              v-if="m.label && m.shown"
              :x="m.flip ? m.x - 4 : m.x + 4"
              :y="box.top + 9"
              :text-anchor="m.flip ? 'end' : 'start'"
              :class="ui.markLabel"
              data-part="markLabel"
              :fill="m.text"
            >
              {{ m.label }}
            </text>
          </g>

          <g v-for="a in annotationMarks" :key="`a-${a.key}`">
            <circle :cx="a.x" :cy="a.y" r="3.5" :fill="a.color" stroke="var(--color-surface)" stroke-width="1.5" />
            <text
              :x="a.anchor === 'end' ? a.x - 6 : a.x + 6"
              :y="a.y - 6"
              :text-anchor="a.anchor"
              :class="ui.markLabel"
              data-part="markLabel"
              :fill="a.color"
            >
              {{ a.label }}
            </text>
          </g>

          <rect
            v-if="selectionBox"
            data-lp-chart-selection
            :x="selectionBox.x"
            :y="box.top"
            :width="selectionBox.width"
            :height="plotHeight(box)"
            fill="var(--color-brand)"
            opacity="0.15"
          />

          <!-- crosshair -->
          <g v-if="crosshair >= 0 && type !== 'bar'">
            <line
              :x1="activeX"
              :x2="activeX"
              :y1="box.top"
              :y2="box.top + plotHeight(box)"
              stroke="var(--color-line-strong)"
              stroke-width="1"
              stroke-dasharray="3 3"
            />
            <circle
              v-for="p in activePoints"
              :key="p.id"
              :cx="activeX"
              :cy="p.y"
              r="4"
              :fill="p.color"
              stroke="var(--color-surface)"
              stroke-width="2"
            />
          </g>

          <!-- x labels -->
          <text
            v-for="l in xLabels"
            :key="l.i"
            :x="l.x"
            :y="height - 8"
            text-anchor="middle"
            :class="[ui.xLabel, FADE, showXAxis ? '' : 'opacity-0', active === l.i ? 'fill-[var(--color-ink)]' : '']"
            data-part="xLabel"
          >
            {{ l.label }}
          </text>
        </svg>
        </LpSwap>

        <!-- tooltip: springs after the pointer (see ChartTooltip) -->
        <ChartTooltip
          v-if="active >= 0 && ready && !(soft && banded && !activeColumn)"
          :label="labels[active]"
          :rows="tooltipRows"
          :target="tooltipTarget"
          :spring="activeColumn ? COLUMN_SPRING : undefined"
          :ui="ui"
        />

        <button
          v-if="zoomable && range && ready"
          type="button"
          :class="ui.reset"
          data-part="reset"
          @click="resetZoom"
        >
          {{ strings.resetZoom }}
        </button>

        <LpLiveRegion :text="readout" />
      </div>
    </LpContextMenu>

    <ChartRangeSelector
      v-if="rangeSelector && ready && width > 0"
      :values="(fullSeries.find((s) => s.values.some((v) => v != null))?.values ?? [])"
      :count="fullCount"
      :range="range"
      :width="width"
      :labels="fullLabels"
      :start-label="strings.rangeStart"
      :end-label="strings.rangeEnd"
      @change="setRange"
    />

    <ChartDataTable
      v-if="dataTable && ready"
      :title="title"
      :labels="fullLabels"
      :series="fullSeries"
      :format="fmtSeries"
    />
  </div>
</template>


<style scoped>
/* On paper the plot is whole, however far its wipe has got. */
@media print {
  .lp-chart-reveal {
    clip-path: none;
  }
}
/* A column's colour eases to and from the surface as the hover moves. */
.lp-chart-bar {
  transition: fill var(--duration-fast) var(--ease-emphasized);
}
/*
 * Soft bars answer a hover by easing, not by switching: the hovered bar lifts
 * a few pixels and the rest fade back, both on the settle curve, and moving
 * from one bar to the next hands over without passing through "nothing
 * hovered" (the dimmed set only changes by the two bars swapping). No ring on
 * a pointer hover: the ring is the keyboard's.
 */
.lp-chart-band {
  animation: lp-chart-band-in var(--duration-medium) var(--ease-settle);
  transition: x var(--duration-medium) var(--ease-settle);
}
@keyframes lp-chart-band-in {
  from {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .lp-chart-band {
    animation: none;
    transition: none;
  }
}
.lp-chart-bar-soft {
  transform-box: fill-box;
  transform-origin: 50% 100%;
  transition:
    opacity var(--duration-medium) var(--ease-settle),
    transform var(--duration-medium) var(--ease-settle),
    fill var(--duration-medium) var(--ease-settle);
}
.lp-chart-bar-soft[data-dim] {
  opacity: 0.42;
}
.lp-chart-bar-soft[data-lifted] {
  transform: translateY(-3px);
}
@media (prefers-reduced-motion: reduce) {
  .lp-chart-bar-soft {
    transition: none;
  }
  .lp-chart-bar-soft[data-lifted] {
    transform: none;
  }
}

/*
 * A series leaving, and the axis it was measured against following it.
 *
 * Both run on the same duration so the curve and its numbers settle together:
 * the axis arriving first would read as the scale having changed for its own
 * reasons, rather than because a series left.
 */
</style>
