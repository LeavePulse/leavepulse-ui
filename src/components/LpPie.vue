<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The pie's parts, for its `ui` prop, `lpConfig({ ui: { pie } })` and `[data-part]` CSS. */
export type PiePart =
  | "root" | "header" | "title" | "subtitle" | "empty" | "body" | "canvas" | "svg" | "callout"
  | "center" | "centerValue" | "centerLabel" | "legend" | "legendItem" | "legendLabel" | "legendCount" | "legendValue"
</script>

<script setup lang="ts">
/*
 * Shares of a whole, as a pie or a donut. Same SVG-and-tokens approach as
 * LpChart; the two differ only by `innerRadius`, so they're one component.
 *
 * Takes ANY number of slices. A circle stops being readable past a handful —
 * slivers can't be compared or clicked — but a shared kit can't dictate how
 * many categories a caller has, so instead of refusing or truncating, the tail
 * is folded into a single "Other" slice (see resolveSlices) that keeps its
 * total, its share and a count of what it stands for. Raise `maxSlices` or pass
 * `0` to draw every slice as given.
 *
 * A donut's hole is the natural place for the headline the chart is about — the
 * total, or whatever the caller puts in the `center` slot.
 */
import { clamp } from "../composables/clamp"
import { isElement, useView, viewWindow } from "../composables/useView"
import { computed, onBeforeUnmount, ref, watch } from "vue"
import { useHotkeys } from "../composables/useHotkeys"
import { easeTravel, flightFraction, prefersReducedMotion } from "../composables/easing"
import { useReveal } from "../composables/useReveal"
import { lerp, useTween } from "../composables/useTween"
import { mixWedges, type Wedge } from "./pieWedges"
import { arcPath, calloutLabels, resolveSlices, formatTick, type PieSlice } from "./chart"
import LegendSwatch from "./LegendSwatch.vue"
import LpCollapse from "./LpCollapse.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus, useMenuItems } from "./menuItems"
import { chartCsv, chartPng } from "./chartExport"
import { downloadFile, fileStem } from "./exportData"
import { MENU_FOCUS_RING } from "../composables/menuHost"
import LpEmptyState from "./LpEmptyState.vue"
import LpNumberFlow from "./LpNumberFlow.vue"
import LpRollingText from "./LpRollingText.vue"
import LpShift from "./LpShift.vue"
import LpSkeleton from "./LpSkeleton.vue"
import LpSwap from "./LpSwap.vue"
import LpTooltip from "./LpTooltip.vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useLabels } from "../composables/useLpConfig"

export interface PieText {
  [key: string]: string
  empty: string
  /** Read out while `loading`; the placeholder itself is silent. */
  loading: string
  other: string
  total: string
  /** "{n} selected"; `{n}` is replaced by the count. */
  selected: string
}

/** A slice, as reported by every interaction event. */
export interface SliceEvent {
  index: number
  label: string
  value: number
  isOther: boolean
}

const props = withDefaults(
  defineProps<{
    slices: PieSlice[]
    type?: "pie" | "donut"
    /** Outer diameter in px. */
    size?: number
    /** Donut only: hole diameter as a fraction of the outer radius (0–1). */
    innerRatio?: number
    title?: string
    subtitle?: string
    /**
     * Keep the largest N-1 slices and sum the rest into "Other". `0` disables
     * the fold and draws every slice — for a caller that knows its data is
     * already few, or that would rather show a crowded circle than a bucket.
     */
    maxSlices?: number
    /** Label for the folded remainder. */
    otherLabel?: string
    /**
     * Draw the slices largest-first instead of in the order given. Ranking
     * always decides which slices survive `maxSlices`; this decides whether it
     * also reorders them.
     */
    sortBySize?: boolean
    /** Appended to values in the legend and tooltip, e.g. " GB". */
    unit?: string
    /** Custom value formatter; overrides the compact 1.2k default. */
    formatValue?: (v: number) => string
    /**
     * Name the slices with leader lines around the circle instead of a legend
     * beside it. Better when the labels are long and self-explanatory (versions,
     * hostnames) and the reader wants share-per-name without cross-referencing a
     * colour; the legend stays better for short, repeated categories.
     */
    labels?: boolean
    /** Callout width reserved for text on each side, in px. */
    labelWidth?: number
    /**
     * Defaults to true, except in `labels` mode — callouts already name every
     * slice, and a legend beside them says the same thing twice. Set it
     * explicitly to have both.
     */
    showLegend?: boolean
    /** Print each slice's percentage next to its legend entry. */
    showPercent?: boolean
    /** Donut only: print the total in the hole. Ignored when #center is used. */
    showTotal?: boolean
    /** Gap between slices in degrees — reads as separate parts, not one disc. */
    padAngle?: number
    /** Corner radius of each slice in px. 0 for hard edges. */
    cornerRadius?: number
    /** How far the hovered slice lifts out of the circle, in px. */
    hoverOffset?: number
    /**
     * Sweep the circle open, clockwise from twelve, when it first comes into
     * view. Turn it off where several are drawn at once and the sweeps would
     * compete rather than read as one arrival.
     */
    animate?: boolean
    /** Sweep time in ms. */
    duration?: number
    /**
     * Right-click menu, built from the slice that was hit and the whole current
     * selection — so an action can apply to one slice or to all the picked ones.
     */
    menuItems?: (slice: SliceEvent, selection: SliceEvent[]) => ContextMenuItemDef[]
    /**
     * The pie's own items before `menuItems`: Copy value (the slice hit, with
     * its share), Export PNG, Export CSV. Default on; false keeps only the
     * app's. Without a legend the circle itself is a Tab stop, so Shift+F10
     * reaches the menu from the keyboard (for the selected slice, if one is).
     */
    menu?: boolean
    emptyLabel?: string
    /**
     * The slices are on their way. A pulsing ring (a disc for `pie`) of the
     * chart's own size stands in, with legend rows beside it when there will be
     * a legend, and eases into the real chart when the data lands.
     */
    loading?: boolean
    /** Legend rows drawn while loading. */
    skeletonRows?: number
    /** Accessible name for the chart. Defaults to a generated summary. */
    ariaLabel?: string
    /** Render the slices as a visually hidden table for screen readers. */
    dataTable?: boolean
    /** Text overrides (`labels` is taken by the callout switch). */
    text?: Partial<PieText>
    /**
     * Classes per part: root, header (title and subtitle), title, subtitle,
     * empty (the no-data state), body (the row of circle and legend), canvas
     * (the circle's box), svg, callout (a slice's label beside the circle),
     * center (a donut's hole), centerValue, centerLabel, legend, legendItem
     * (a slice's button), legendLabel, legendCount (an "other" bucket's
     * count), legendValue.
     */
    ui?: UiOverrides<PiePart>
  }>(),
  {
    type: "donut",
    size: 180,
    loading: false,
    skeletonRows: 4,
    // Explicitly undefined: Vue casts an absent boolean prop to `false`, which
    // made `showLegend ?? !labels` read "hide" and dropped the legend unless
    // it was asked for by name.
    showLegend: undefined,
    innerRatio: 0.62,
    maxSlices: 6,
    showPercent: true,
    showTotal: true,
    labelWidth: 140,
    padAngle: 1.5,
    cornerRadius: 4,
    hoverOffset: 8,
    animate: true,
    dataTable: false,
    duration: 900,
    menu: true,
  },
)

const emit = defineEmits<{
  (e: "sliceClick", payload: SliceEvent): void
  /** The full selection after any change — click, Ctrl, Shift, drag or clear. */
  (e: "selectionChange", payload: SliceEvent[]): void
  /** Right-click, fired before `menuItems` is consulted. */
  (e: "sliceContextMenu", payload: SliceEvent): void
}>()

const strings = useLabels<PieText>(
  "pie",
  { empty: "No data", loading: "Loading", other: "Other", total: "total", selected: "{n} selected" },
  () => props.text,
)

const resolved = computed(() =>
  resolveSlices(
    props.slices,
    props.maxSlices || undefined,
    props.otherLabel ?? strings.value.other,
    !props.sortBySize,
  ),
)

const hasData = computed(() => resolved.value.slices.length > 0)

const legendShown = computed(() => props.showLegend ?? !props.labels)

/* Which of the three the chart area holds; the key of its swap. */
const viewState = computed(() => (props.loading ? "loading" : hasData.value ? "chart" : "empty"))

const fmt = (v: number): string =>
  `${props.formatValue ? props.formatValue(v) : formatTick(v)}${props.unit ?? ""}`

const pct = (fraction: number): string => {
  const p = fraction * 100
  // Never round a present slice down to "0%" — it reads as absent.
  if (p > 0 && p < 0.1) return "<0.1%"
  return `${Number(p.toFixed(p < 10 ? 1 : 0))}%`
}

/* Angles first, separately: the label layout needs them before the paths can be
   placed (the canvas height depends on how many labels there are). */
const arcAngles = computed(() => {
  const list = resolved.value.slices
  const pad = list.length > 1 ? (props.padAngle * Math.PI) / 180 : 0
  let angle = -Math.PI / 2

  return list.map((s, index) => {
    const sweep = s.fraction * Math.PI * 2
    const start = angle
    angle += sweep
    // A pad wider than the slice itself would invert it; clamp to a hairline.
    const gap = Math.min(pad, sweep * 0.5)
    return { index, slice: s, start: start + gap / 2, end: angle - gap / 2, mid: start + sweep / 2 }
  })
})

/*
 * Callouts need room on both sides for their text, so the canvas grows while
 * the circle keeps its `size`. Everything below is measured from the canvas
 * centre, which is why cx and cy are tracked separately.
 */
/* The radial leg is long enough that leaders fan out clearly before they turn;
   too short and a cluster of slivers bends almost on the rim. */
const ELBOW = 16
const RUN = 14
const LABEL_LINE = 17

const canvasWidth = computed(() =>
  props.labels ? props.size + (props.labelWidth + ELBOW + RUN) * 2 : props.size,
)

/*
 * Stacked labels can need more vertical room than the circle itself — sized by
 * the FULLER SIDE, not the total. Splitting 20 labels across two columns needs
 * room for ten, not twenty; sizing by the total left the columns loose while
 * sizing by half exactly would overflow whenever the split is uneven (the
 * balancing pass allows one side to hold the extra).
 */
const canvasHeight = computed(() => {
  if (!props.labels) return props.size
  /*
   * Tall enough for the column that actually forms. Labels are assigned by
   * geometry, so the split follows the data rather than being even — a chart
   * whose slices bunch on one side puts most of its labels there, and sizing for
   * a 50/50 split would clip them. Counting each side's real occupancy sizes the
   * box for the fuller one.
   */
  const right = arcAngles.value.filter((a) => Math.cos(a.mid) >= 0).length
  const perSide = Math.max(right, arcAngles.value.length - right) + 2
  return Math.max(props.size, perSide * LABEL_LINE + 16)
})

const cx = computed(() => canvasWidth.value / 2)
const cy = computed(() => canvasHeight.value / 2)

// The lift has to come out of the radius, not out of the box: a slice that
// grows past the viewBox would be clipped mid-hover.
const outer = computed(() => props.size / 2 - 2 - props.hoverOffset)

/*
 * The placeholder ring sits exactly where the slices will: inset by the same
 * margin as `outer`, and as thick as the band between `outer` and `inner` (a
 * pie, with no hole, is a full disc).
 */
const skeletonRing = computed(() => {
  const inset = props.size / 2 - outer.value
  const band = props.type === "donut" ? outer.value - inner.value : outer.value
  return { inset: `${inset}px`, borderWidth: `${Math.max(1, band)}px` }
})
const inner = computed(() =>
  props.type === "donut" ? outer.value * clamp(props.innerRatio, 0, 0.95) : 0,
)

/*
 * Angles run clockwise from twelve o'clock, which is where a circle is read
 * from. The pad is taken off each slice's own sweep and only when there is more
 * than one slice — a lone slice with a gap would be a circle with a nick in it.
 */
/*
 * A slice is the same slice across data changes when it keeps its label. The
 * index is no identity: a category inserted at the front would hand every
 * other slice its neighbour's place, and the arcs would trade colours as they
 * moved. The occurrence count only separates two slices that share a label.
 */
const sliceKeys = computed(() => {
  const seen = new Map<string, number>()
  return resolved.value.slices.map((s) => {
    const n = seen.get(s.label) ?? 0
    seen.set(s.label, n + 1)
    return `${s.isOther ? "other" : "slice"}:${s.label}#${n}`
  })
})

const arcs = computed(() =>
  arcAngles.value.map(({ slice, start, end, mid, index }) => ({
    ...slice,
    key: sliceKeys.value[index],
    d: arcPath(cx.value, cy.value, outer.value, inner.value, start, end, props.cornerRadius),
    /*
     * Push along the slice's own bisector, so it moves straight out of the
     * circle rather than sideways.
     *
     * As an SVG `transform` attribute, not a CSS `translate`: Vue binds the
     * latter as an inline style, and on an SVG <path> that produced no style
     * attribute at all — the wedge never moved, though the dimming beside it
     * worked and made it look as if it had.
     */
    lift: `translate(${(Math.cos(mid) * props.hoverOffset).toFixed(2)} ${(
      Math.sin(mid) * props.hoverOffset
    ).toFixed(2)})`,
  })),
)

/*
 * The circle sweeps open clockwise from twelve, the way it is read.
 *
 * A wedge-shaped clip does the work, so nothing about the slices themselves
 * changes — they are drawn once, at their final geometry, and simply revealed.
 * Growing each slice's own angle instead would re-lay the callouts on every
 * frame and shuffle the labels around the rim.
 *
 * The wedge is an `arcPath` from the same helper the slices use, at a radius
 * comfortably past the rim so the lift on a hovered slice is never clipped.
 */
const { el: revealAnchor, revealed } = useReveal({ immediate: () => !props.animate })

const sweep = ref(props.animate ? 0 : 1)
let sweepFrame = 0

const stopSweep = () => {
  if (sweepFrame) cancelAnimationFrame(sweepFrame)
  sweepFrame = 0
}

const runSweep = () => {
  stopSweep()
  if (prefersReducedMotion() || props.duration <= 0) {
    sweep.value = 1
    return
  }
  const started = performance.now()
  const step = (now: number) => {
    const t = flightFraction(now, started, props.duration)
    // The sweep is a journey around the circle, so it eases like one.
    sweep.value = easeTravel(t)
    sweepFrame = t < 1 ? requestAnimationFrame(step) : 0
  }
  sweepFrame = requestAnimationFrame(step)
}

/*
 * Held while `loading`: the placeholder is what is on screen then, and a sweep
 * spent on it would leave the slices to appear already complete. A new load
 * closes the circle again, so the data that follows sweeps in like the first.
 */
watch(
  () => revealed.value && !props.loading,
  (go) => {
    if (go && props.animate) runSweep()
  },
  { immediate: true },
)

watch(
  () => props.loading,
  (loading) => {
    if (!loading || !props.animate) return
    stopSweep()
    sweep.value = 0
  },
)

onBeforeUnmount(stopSweep)

const sweepId = `lp-pie-${Math.random().toString(36).slice(2, 9)}`

/** Full circle once the sweep completes, so nothing stays clipped. */
const sweepPath = computed(() => {
  const start = -Math.PI / 2
  const radius = outer.value + props.hoverOffset + 4
  return arcPath(cx.value, cy.value, radius, 0, start, start + Math.PI * 2 * sweep.value)
})

/*
 * What is DRAWN, as opposed to what is: each slice's span as fractions of the
 * circle, travelling from the last data to the new.
 *
 * Laid end to end from sizes every frame (mixWedges, pieWedges.ts), so the
 * circle stays closed throughout: a slice that grows pushes the next one round
 * rather than overlapping it, a new slice opens from a zero-width sliver where
 * it will sit, a removed one closes where it was, and a re-sort moves each
 * slice that changes place by closing it there and opening it at its new
 * place at once, instead of sweeping it across the others.
 *
 * Only the drawing moves. Hit areas, callouts, the legend and every event keep
 * reading `arcs`, the data as it now is: a click mid-move lands on the slice
 * the reader is aiming at, which is where it is going, and callouts laid out
 * per frame would reshuffle their stacked labels as the slices slid.
 */
const wedges = computed<Wedge[]>(() => {
  let at = 0
  return resolved.value.slices.map((s, i) => {
    const w = { key: sliceKeys.value[i], from: at, to: at + s.fraction, color: s.color }
    at = w.to
    return w
  })
})

/*
 * The sweep and the tween never overlap: while the circle is still to open
 * (not yet scrolled to, or closed again for a load) a change simply lands, and
 * the data that follows sweeps in like the first.
 */
const shownWedges = useTween(() => wedges.value, mixWedges, {
  enabled: () => props.animate && sweep.value >= 1,
})

/*
 * The legend's figures count to their new values, and a figure's text changes
 * width as it goes ("8.13k" is wider than "12k"): the legend column, and the
 * circle and everything beside it, shook on every frame. Each figure keeps the
 * width of the widest text it passes through between the old value and the new
 * one, measured in characters of its monospace font.
 */
const figureChars = ref(0)
watch(
  () => ({ percent: props.showPercent, figures: arcs.value.map((a) => [a.key, props.showPercent ? a.fraction : a.value] as const) }),
  ({ percent, figures: next }, previous) => {
    const text = percent ? pct : fmt
    // A switch between shares and values is not a journey: a share read as a
    // value (or the reverse) passed through figures neither end shows, and
    // the column took the width of "120000%".
    const before = new Map(previous?.percent === percent ? previous.figures : [])
    let widest = 0
    for (const [key, to] of next) {
      const from = before.get(key) ?? to
      for (let k = 0; k <= 8; k++) widest = Math.max(widest, text(lerp(from, to, k / 8)).length)
    }
    figureChars.value = widest
  },
  { immediate: true },
)

const drawn = computed(() => {
  const indexOf = new Map(arcs.value.map((a, i) => [a.key, i]))
  const pad = arcs.value.length > 1 ? (props.padAngle * Math.PI) / 180 : 0
  const TURN = Math.PI * 2
  return shownWedges.value
    .filter((w) => w.to - w.from > 1e-5)
    .map((w) => {
      const sweepAngle = (w.to - w.from) * TURN
      const start = -Math.PI / 2 + w.from * TURN
      const gap = Math.min(pad, sweepAngle * 0.5)
      const mid = start + sweepAngle / 2
      return {
        key: w.key,
        /* -1 for a slice on its way out: no longer data, so never lifted. */
        index: indexOf.get(w.key) ?? -1,
        color: w.color,
        d: arcPath(
          cx.value,
          cy.value,
          outer.value,
          inner.value,
          start + gap / 2,
          start + sweepAngle - gap / 2,
          props.cornerRadius,
        ),
        lift: `translate(${(Math.cos(mid) * props.hoverOffset).toFixed(2)} ${(
          Math.sin(mid) * props.hoverOffset
        ).toFixed(2)})`,
      }
    })
})

const callouts = computed(() =>
  props.labels
    ? calloutLabels(
        arcAngles.value.map((a) => ({ index: a.index, mid: a.mid })),
        cx.value,
        cy.value,
        outer.value,
        ELBOW,
        RUN,
        LABEL_LINE,
        canvasHeight.value,
      )
    : [],
)

/*
 * Hover and selection are separate states, because they answer different
 * questions. Hovering LIFTS the slice under the pointer — a local, positive
 * response that leaves the rest alone. Selecting is a claim about the whole
 * chart, and that is when everything unselected recedes; dimming on mere hover
 * would make the circle flicker as the pointer crossed it.
 *
 * Selection is a SET, following the conventions of every list people already
 * know: click replaces it, Ctrl/Cmd toggles one, Shift takes the run from the
 * anchor, and dragging across the circle picks up whatever it passes over. A
 * chart people compare slices in needs "these two, not that one", which a
 * single-selection model can't express.
 */
const active = ref(-1)
const selected = ref(new Set<number>())
/** Where a Shift-range starts: the last slice touched deliberately. */
const anchor = ref(-1)
const dragging = ref(false)

const isSelected = (i: number) => selected.value.has(i)

/*
 * Indices only mean something against the slices they were taken from. When
 * the data changes shape, a selection or hover pointing past the end would read
 * a slice that no longer exists, so anything out of range is dropped.
 */
watch(
  () => arcs.value.length,
  (n) => {
    if (active.value >= n) active.value = -1
    if (anchor.value >= n) anchor.value = -1
    if ([...selected.value].some((i) => i >= n)) {
      selected.value = new Set([...selected.value].filter((i) => i < n))
      emitSelection()
    }
  },
)

const payloadFor = (i: number) => {
  const a = arcs.value[i]
  return { index: i, label: a.label, value: a.value, isOther: a.isOther }
}

const emitSelection = () => {
  const indices = [...selected.value].sort((x, y) => x - y)
  emit("selectionChange", indices.map(payloadFor))
}

const rangeTo = (i: number) => {
  const from = anchor.value < 0 ? i : anchor.value
  const [lo, hi] = from <= i ? [from, i] : [i, from]
  const next = new Set(selected.value)
  for (let k = lo; k <= hi; k++) next.add(k)
  return next
}

type Modifiers = Pick<MouseEvent, "button" | "shiftKey" | "ctrlKey" | "metaKey">

const onSlicePointerDown = (i: number, e: Modifiers, drag = true) => {
  // Right-click opens a menu; it must not disturb a selection the menu acts on.
  if (e.button === 2) return

  if (e.shiftKey) {
    selected.value = rangeTo(i)
  } else if (e.ctrlKey || e.metaKey) {
    const next = new Set(selected.value)
    if (next.has(i)) next.delete(i)
    else next.add(i)
    selected.value = next
    anchor.value = i
  } else {
    // A plain click on the only selected slice clears, so the circle can be
    // reset without hunting for empty space.
    const only = selected.value.size === 1 && selected.value.has(i)
    selected.value = only ? new Set() : new Set([i])
    anchor.value = only ? -1 : i
    if (!only && drag) beginDrag()
  }
  emitSelection()
  emit("sliceClick", payloadFor(i))
}

/* Enter and Space on a legend entry arrive as a click with no pointer behind
   it (detail 0); pointer clicks were already handled on pointerdown. */
const onLegendClick = (i: number, e: MouseEvent) => {
  if (e.detail === 0) onSlicePointerDown(i, e, false)
}

/** Drag across slices to gather them — same gesture as a rubber-band in a list. */
const onSlicePointerEnter = (i: number) => {
  clearTimeout(leaveTimer)
  active.value = i
  if (!dragging.value || selected.value.has(i)) return
  const next = new Set(selected.value)
  next.add(i)
  selected.value = next
  emitSelection()
}

/*
 * A drag that ends outside the component never fires our own pointerup, and the
 * circle would then keep gathering slices on the next hover. Bind to the window
 * for the duration of the gesture only — the same shape LpScrollArea and
 * LpDrawer use for their drags — rather than holding a global listener for the
 * component's whole life.
 */
/*
 * Leaving a slice for the canvas — the donut's hole, the gaps between wedges —
 * is not leaving the chart, so the svg's own pointerleave never fires and the
 * hover would stay on the last slice touched. Clearing per slice means the
 * readout and the tooltip both let go the moment the pointer is over nothing.
 * Guarded by index so a move straight onto a neighbour (whose pointerenter has
 * already run) doesn't immediately undo it.
 */
let leaveTimer: ReturnType<typeof setTimeout> | undefined

const onSlicePointerLeave = (i: number) => {
  if (active.value !== i) return
  /*
   * Deferred by a frame or two: crossing from one wedge to the next passes over
   * the gap between them, and clearing immediately made the readout blink and
   * the tooltip close and reopen on every crossing. A neighbour's pointerenter
   * cancels this before it runs; only landing on nothing lets it through.
   */
  clearTimeout(leaveTimer)
  leaveTimer = setTimeout(() => {
    if (active.value === i) active.value = -1
  }, 60)
}

/*
 * Leaving the chart itself is unambiguous — drop the hover at once, without the
 * grace period that covers the gaps between wedges.
 *
 * Except when the pointer "left" onto the tooltip. The tip is placed AT the
 * cursor, and although it takes no pointer events the browser still resolves it
 * as the element being entered, so crossing a wedge boundary underneath it
 * reports a pointerleave from the whole svg with the tip as relatedTarget.
 * Treated as a real exit, that closed the tip the instant it got in its own way.
 */
const leaveChart = (e: PointerEvent) => {
  // relatedTarget can be the panel itself or reka's positioning wrapper around
  // it, so look both up and down from wherever the pointer was reported to go.
  const to = e.relatedTarget
  if (
    isElement(to) &&
    (to.closest("[data-lp-follow]") || to.querySelector("[data-lp-follow]"))
  )
    return
  clearTimeout(leaveTimer)
  active.value = -1
  endDrag()
}

const view = useView()

// Where the pointer is held: inside an LpFrame its release stays in the frame's window.
let dragWindow: Window | null = null

const endDrag = () => {
  dragging.value = false
  dragWindow?.removeEventListener("pointerup", endDrag)
  dragWindow?.removeEventListener("pointercancel", endDrag)
  dragWindow = null
}

const beginDrag = () => {
  dragging.value = true
  dragWindow = viewWindow(view.value)
  dragWindow.addEventListener("pointerup", endDrag)
  dragWindow.addEventListener("pointercancel", endDrag)
}

onBeforeUnmount(() => {
  endDrag()
  clearTimeout(leaveTimer)
})

const clearSelection = () => {
  if (!selected.value.size) return
  selected.value = new Set()
  anchor.value = -1
  emitSelection()
}

/*
 * Escape drops the selection, the way it dismisses any transient state. Global
 * rather than on the chart because a selection made with the mouse leaves focus
 * nowhere in particular — requiring the user to focus the chart first would
 * make the key useless exactly when they reach for it. Only armed while
 * something is selected, so the chart never swallows an Escape meant for a
 * dialog or a menu above it.
 */
useHotkeys(
  () => [{ key: "escape", allowInInput: true, handler: clearSelection }],
  { enabled: () => selected.value.size > 0 },
)

const menuPoint = ref<{ index: number; label: string; value: number; isOther: boolean } | null>(
  null,
)

// The kit's shared copy and the wording of the pie's own items (scope "menu"); the CSV's label column is the chart's.
const menuText = useMenuItems()
const csvText = useLabels<{ xColumn: string }>("chart", { xColumn: "Label" })
const svgEl = ref<SVGSVGElement | null>(null)

/** The slices as CSV: a label column and one of values (named by the title). */
function exportCsv(): string {
  const csv = chartCsv({
    labels: arcs.value.map((a) => a.label),
    series: [{ id: "value", name: props.title ?? "", values: arcs.value.map((a) => a.value) }],
    xColumn: csvText.value.xColumn,
  })
  downloadFile(`${fileStem(props.title, "chart")}.csv`, csv, "text/csv;charset=utf-8", svgEl.value?.ownerDocument)
  return csv
}

/** The circle as a picture, in the theme it is shown in, the legend painted above it. */
async function exportPng(): Promise<Blob | null> {
  const svg = svgEl.value
  if (!svg) return null
  const legend = arcs.value.map((a) => ({ name: a.label, color: a.color }))
  const blob = await chartPng({ svg, root: revealAnchor.value as HTMLElement | null, title: props.title, legend })
  downloadFile(`${fileStem(props.title, "chart")}.png`, blob, undefined, svg.ownerDocument)
  return blob
}

const menuEntries = computed(() => {
  const point = menuPoint.value
  const t = menuText.labels.value
  const arc = point ? arcs.value[point.index] : undefined
  const own: ContextMenuItemDef[] = props.menu && hasData.value
    ? [
        ...(point && arc ? [menuText.copyItem(`${point.label}: ${fmt(point.value)} (${pct(arc.fraction)})`, t.copyValue)] : []),
        { label: t.exportPng, icon: "lucide:file-image", onSelect: () => void exportPng() },
        { label: t.exportCsv, icon: "lucide:file-spreadsheet", onSelect: () => void exportCsv() },
      ]
    : []
  const app = props.menuItems && point
    ? props.menuItems(point, [...selected.value].sort((x, y) => x - y).map(payloadFor))
    : []
  return joinMenus(own, app)
})

/* Every right-click starts over: the slice or legend row hit sets the point on the way up. */
const clearMenuPoint = () => (menuPoint.value = null)
/* Shift+F10 or the menu key on the focused circle: the lone selected slice, if one is. */
const onCircleContextMenu = (event: MouseEvent) => {
  if (event.target !== event.currentTarget) return
  const only = selected.value.size === 1 ? [...selected.value][0]! : -1
  if (only >= 0 && only < arcs.value.length) menuPoint.value = payloadFor(only)
}
/* The circle is the keyboard's way to the menu only where no legend offers one. */
const circleStop = computed(() => !legendShown.value && (props.menu || !!props.menuItems))

defineExpose({ exportCsv, exportPng })

/*
 * A right-click on an unselected slice moves the selection to it — the menu
 * must act on what the user pointed at. Right-clicking INSIDE an existing
 * selection keeps it, so a menu can operate on all of the picked slices.
 */
const onSliceContextMenu = (i: number) => {
  if (!selected.value.has(i)) {
    selected.value = new Set([i])
    anchor.value = i
    emitSelection()
  }
  menuPoint.value = payloadFor(i)
  emit("sliceContextMenu", menuPoint.value)
}

/** The slice the centre reads out: the hovered one, else a lone selection. */
const focused = computed(() => {
  const n = arcs.value.length
  if (active.value >= 0 && active.value < n) return active.value
  const only = selected.value.size === 1 ? [...selected.value][0] : -1
  return only < n ? only : -1
})

/** Unselected slices only recede once something is actually selected. */
const dimmed = (i: number) => selected.value.size > 0 && !selected.value.has(i)

const total = computed(() => resolved.value.total)

const selectedArcs = computed(() =>
  [...selected.value]
    .sort((x, y) => x - y)
    .filter((i) => i < arcs.value.length)
    .map((i) => arcs.value[i]),
)

/** The slice under the pointer; null over the gaps, which disables the tip. */
const hovered = computed(() => arcs.value[active.value] ?? null)

/* Sticky copy for the tooltip's own contents: `hovered` drops to null the
   instant the pointer leaves a slice, and reading it directly would blank the
   panel before its exit animation had run. */
const tipSlice = ref<(typeof arcs.value)[number] | null>(null)
watch(hovered, (v) => {
  if (v) tipSlice.value = v
})

/* The raw number, so the centre can COUNT to it rather than cut. */
const centreValue = computed(() => {
  if (focused.value >= 0) return arcs.value[focused.value].value
  if (selected.value.size > 1)
    return selectedArcs.value.reduce((sum, a) => sum + a.value, 0)
  return total.value
})

const centreLabel = computed(() => {
  if (focused.value >= 0) return arcs.value[focused.value].label
  if (selected.value.size > 1)
    return strings.value.selected.replace("{n}", String(selected.value.size))
  return strings.value.total
})

const summary = computed(
  () =>
    props.ariaLabel ??
    [
      props.title,
      ...arcs.value.map((a) => `${a.label}: ${fmt(a.value)} (${pct(a.fraction)})`),
    ]
      .filter(Boolean)
      .join(", "),
)

// The pie sets its own gap between chart and legend, which a narrow card has to close up.
const ui = useUi<PiePart>(
  "pie",
  () => ({
    root: "flex flex-col gap-3",
    header: "flex flex-col gap-0.5",
    title: "text-sm font-medium text-ink",
    subtitle: "text-xs text-muted",
    empty: "justify-center rounded-control border border-dashed border-line px-3 py-0",
    body: "flex flex-wrap items-start gap-x-6 gap-y-3",
    canvas: "relative max-w-full shrink-0 max-sm:mx-auto",
    svg: "block size-full touch-none select-none",
    callout: "text-[11px]",
    center: "pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center",
    centerValue: "font-mono text-xl font-medium text-ink",
    centerLabel: "max-w-[80%] text-[11px] text-muted",
    legend: "flex min-w-0 flex-col gap-1.5",
    legendItem: "group flex cursor-pointer items-center gap-2 rounded-inner px-1 py-0.5 text-xs outline-none transition-[opacity,background-color] duration-fast focus-visible:ring-2 focus-visible:ring-ring",
    legendLabel: "truncate text-muted-strong group-hover:text-ink",
    legendCount: "shrink-0 text-muted",
    legendValue: "ml-auto shrink-0 pl-2 text-right font-mono tabular-nums text-muted",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="revealAnchor"
    :class="rootClass"
    :aria-busy="loading || undefined"
    v-bind="rest"
    data-lp-pie
    data-part="root">
    <div v-if="title || subtitle" :class="ui.header" data-part="header">
      <span v-if="title" :class="ui.title" data-part="title">{{ title }}</span>
      <span v-if="subtitle" :class="ui.subtitle" data-part="subtitle">{{ subtitle }}</span>
    </div>

    <!-- Placeholder, empty state and chart differ in height (a legend can run
         taller than the circle), so the swap eases the box between them. -->
    <LpSwap :swap-key="viewState">
    <div v-if="loading">
      <span class="sr-only">{{ strings.loading }}</span>
      <LpSkeleton class="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div class="relative max-w-full shrink-0 max-sm:mx-auto" :style="{ width: `${size}px`, height: `${size}px` }">
          <div
            class="lp-skeleton-item absolute rounded-full border-surface-soft"
            :style="{ inset: skeletonRing.inset, borderWidth: skeletonRing.borderWidth, borderStyle: 'solid' }"
          />
        </div>
        <div v-if="legendShown" class="flex min-w-0 flex-col gap-1.5">
          <div v-for="n in skeletonRows" :key="n" class="flex items-center gap-2 px-1 py-0.5">
            <span class="lp-skeleton-item size-2 shrink-0 rounded-full bg-surface-soft" />
            <span class="lp-skeleton-item h-2.5 rounded-control bg-surface-soft" :style="{ width: `${56 + ((n * 23) % 40)}px` }" />
            <span class="lp-skeleton-item ml-auto h-2.5 w-8 shrink-0 rounded-control bg-surface-soft" />
          </div>
        </div>
      </LpSkeleton>
    </div>

    <LpEmptyState
      v-else-if="!hasData"
      compact
      icon="lucide:chart-pie"
      :title="emptyLabel ?? strings.empty"
      :class="ui.empty"
      data-part="empty"
      :style="{ width: `${size}px`, height: `${size}px` }"
    />

    <!-- items-start, not items-center: an unfolded legend can be taller than
         the circle, and centring would push the circle down past it. -->
    <LpContextMenu v-else :items="menuEntries" :always="menu || !!menuItems">
        <div :class="ui.body" data-part="body" @contextmenu.capture="clearMenuPoint">
        <!--
          One tooltip for the whole circle, following the cursor, rather than one
          per slice. reka anchors a tip to an HTML box, and an SVG <path> gives
          it nothing to measure — a per-slice tip simply never positioned itself.
          Wrapping the container and reading the hovered slice gets the kit's
          themed tip while keeping it beside the wedge under the pointer.
        -->
        <!-- Disabled while no slice is under the pointer: the trigger is the
             whole canvas, so the gaps, the corners and a donut's hole would
             otherwise open an empty panel. -->
        <LpTooltip :delay="80" follow-cursor side="top" :disabled="!hovered">
          <template #content>
            <!--
              Held from the last hovered slice so the panel keeps its text
              through the closing animation instead of emptying first.

              The tip stays put while the pointer crosses from one slice to the
              next, so its text would otherwise hard-cut mid-glide: rolling the
              label and counting the figure make it read as one readout being
              updated rather than as a new tip that happens to be in the same
              place.
            -->
            <!-- Eased: the label and the figure change width as the pointer
                 crosses slices, and an unmanaged panel snaps to each new size. -->
            <LpShift v-if="tipSlice" axis="width">
              <span class="flex items-center gap-1.5">
              <span
                class="size-1.5 shrink-0 rounded-full transition-colors duration-fast"
                :style="{ backgroundColor: tipSlice.color }"
              />
              <LpRollingText
                class="text-muted-strong"
                :value="tipSlice.label"
                :duration="200"
                align="start"
              />
              <LpNumberFlow
                class="font-mono text-ink"
                :value="tipSlice.value"
                :duration="240"
                :format="fmt"
                :animate-on-mount="false"
              />
              <LpRollingText
                class="text-muted"
                :value="pct(tipSlice.fraction)"
                :duration="200"
                align="end"
              />
              </span>
            </LpShift>
          </template>
            <!-- The canvas keeps its natural size where there is room and scales
                 down as a whole where there is not (a phone, a narrow column):
                 the callout labels widen the box well past the circle, and at a
                 fixed width they ran off the screen. -->
            <div
              :class="ui.canvas"
              data-part="canvas"
              :style="{ width: `${canvasWidth}px`, aspectRatio: `${canvasWidth} / ${canvasHeight}` }"
            >
            <!-- Clicking the empty middle (or the gaps) clears, so a selection can
                 be dropped without hunting for somewhere outside the chart. -->
            <svg
              ref="svgEl"
              :viewBox="`0 0 ${canvasWidth} ${canvasHeight}`"
              :class="[ui.svg, circleStop ? MENU_FOCUS_RING : '']"
              data-part="svg"
              role="img"
              :tabindex="circleStop ? 0 : undefined"
              :aria-label="summary"
              @contextmenu="onCircleContextMenu"
              @pointerleave="leaveChart"
              @pointerup="endDrag"
              @click.self="clearSelection"
            >
              <!--
                Drawing and hit-testing are SEPARATE paths, and only the drawn
                one moves.

                A wedge that lifts on hover slides out from under the very
                pointer that lifted it: the cursor lands in the gap it left, the
                hover drops, the wedge falls back, and it is under the pointer
                again — so it oscillates for as long as the mouse rests near the
                edge. Keeping the interactive copy fixed means the region being
                hovered never changes shape, and the lift is purely cosmetic.
              -->
              <defs v-if="animate">
                <clipPath :id="`${sweepId}-sweep`">
                  <path :d="sweepPath" />
                </clipPath>
              </defs>

              <!-- Only the DRAWN slices are clipped. The hit areas below stay
                   whole, so a pointer resting where the sweep has not yet
                   reached still belongs to the slice it is over rather than to
                   nothing. -->
              <g :clip-path="animate ? `url(#${sweepId}-sweep)` : undefined">
                <path
                  v-for="w in drawn"
                  :key="w.key"
                  :d="w.d"
                  :fill="w.color"
                  class="pointer-events-none transition-[transform,opacity] duration-medium ease-[var(--ease-emphasized)] motion-reduce:transition-none"
                  :transform="w.index >= 0 && active === w.index ? w.lift : undefined"
                  :opacity="dimmed(w.index) ? 0.28 : 1"
                />
              </g>

              <!-- Invisible, unmoving, and on top: the actual hit area. -->
              <path
                v-for="(a, i) in arcs"
                :key="`hit-${a.key}`"
                :d="a.d"
                fill="transparent"
                class="cursor-pointer"
                @pointerenter="onSlicePointerEnter(i)"
                @pointerleave="onSlicePointerLeave(i)"
                @pointerdown="onSlicePointerDown(i, $event)"
                @contextmenu="onSliceContextMenu(i)"
              />

              <!-- Callouts. Drawn after the slices so a leader is never buried,
                   and hoverable as one unit with the slice they name. -->
              <g v-if="labels">
                <g
                  v-for="c in callouts"
                  :key="`c-${c.index}`"
                  class="cursor-pointer transition-opacity duration-fast"
                  :opacity="dimmed(c.index) ? 0.35 : 1"
                  @pointerenter="onSlicePointerEnter(c.index)"
                  @pointerleave="onSlicePointerLeave(c.index)"
                  @pointerdown="onSlicePointerDown(c.index, $event)"
                  @contextmenu="onSliceContextMenu(c.index)"
                >
                  <polyline
                    :points="c.points"
                    fill="none"
                    :stroke="arcs[c.index].color"
                    stroke-width="1"
                  />
                  <text
                    :x="c.x"
                    :y="c.y"
                    :text-anchor="c.side === 'right' ? 'start' : 'end'"
                    dominant-baseline="middle"
                    data-part="callout"
                    :class="[ui.callout, active === c.index ? 'fill-[var(--color-ink)]' : 'fill-[var(--color-muted-strong)]']"
                  >
                    {{ arcs[c.index].label }}: {{ pct(arcs[c.index].fraction) }}
                  </text>
                </g>
              </g>
            </svg>

            <!-- The hole carries the headline: the hovered slice, or the total. -->
            <!-- An overlay in the hole, so it fades when `showTotal` is switched. -->
            <Transition
              enter-active-class="transition-opacity duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
              enter-from-class="opacity-0"
              leave-active-class="transition-opacity duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
              leave-to-class="opacity-0"
            >
            <div
              v-if="type === 'donut' && (showTotal || $slots.center)"
              :class="ui.center"
              data-part="center"
            >
              <slot
                name="center"
                :total="total"
                :active="focused >= 0 ? arcs[focused] : null"
                :selection="selectedArcs"
              >
                <!-- One slice in focus reads out itself; several selected read out
                     their sum, which is the question a multi-selection asks.
                     The figure counts across and the caption rolls, so moving
                     between slices reads as one readout changing rather than as
                     two unrelated labels blinking. -->
                <LpNumberFlow
                  :class="ui.centerValue"
                  data-part="centerValue"
                  :value="centreValue"
                  :duration="360"
                  :format="fmt"
                  :animate-on-mount="false"
                />
                <LpRollingText
                  :class="ui.centerLabel"
                  data-part="centerLabel"
                  :value="centreLabel"
                  :duration="260"
                />
              </slot>
            </div>
            </Transition>
          </div>
        </LpTooltip>

        <!-- The legend is the same control surface as the circle: identical
             modifiers, and slivers too small to hit are reachable here. -->
        <!-- Eases when the figures need more room or less. -->
        <!-- Folds away and back when `showLegend` is switched. Height only:
             beside the circle nothing follows it, and wrapped under the circle
             the height is what the page feels. -->
        <LpCollapse :open="legendShown" class="min-w-0">
        <LpShift axis="width" class="min-w-0">
          <!-- A re-sort slides each row to its new place (move-class) instead
               of reprinting the list in the new order. The row's own
               transition is replaced for the move, hence the `!`. -->
          <TransitionGroup
            tag="div"
            :class="ui.legend"
            data-part="legend"
            move-class="transition-[transform,opacity,background-color]! duration-(--duration-medium)! ease-(--ease-emphasized)! motion-reduce:transition-none!"
            @pointerup="endDrag"
          >
            <button
              v-for="(a, i) in arcs"
              :key="a.key"
              type="button"
              data-part="legendItem"
              :class="[ui.legendItem, dimmed(i) ? 'opacity-45' : '', isSelected(i) ? 'bg-surface-soft' : '']"
              :aria-pressed="isSelected(i)"
              @pointerenter="onSlicePointerEnter(i)"
              @pointerleave="onSlicePointerLeave(i)"
              @pointerdown="onSlicePointerDown(i, $event)"
              @click="onLegendClick(i, $event)"
              @focus="active = i"
              @blur="active === i && (active = -1)"
              @contextmenu="onSliceContextMenu(i)"
            >
              <LegendSwatch :color="a.color" />
              <span :class="ui.legendLabel" data-part="legendLabel">{{ a.label }}</span>
              <!-- What the bucket stands for, so a fold is never a silent loss. -->
              <span v-if="a.isOther" :class="ui.legendCount" data-part="legendCount">({{ a.count }})</span>
              <!-- Counts to the new figure, on the same beat as its slice resizing.
                   Switching between shares and values is a different figure,
                   not a count from one to the other: it rolls over to it
                   (LpRollingText keyed by what is shown) while its width eases
                   (LpShift), from the end the figure is aligned to. -->
              <LpShift axis="width" anchor="end" class="ms-auto flex shrink-0">
                <LpRollingText :value="showPercent ? 'percent' : 'value'" align="end">
                  <LpNumberFlow
                    :class="ui.legendValue"
                    data-part="legendValue"
                    :style="{ minWidth: `calc(${figureChars}ch + 0.5rem)` }"
                    :value="showPercent ? a.fraction : a.value"
                    :duration="360"
                    :format="showPercent ? pct : fmt"
                    :animate-on-mount="false"
                  />
                </LpRollingText>
              </LpShift>
            </button>
          </TransitionGroup>
        </LpShift>
        </LpCollapse>
      </div>
    </LpContextMenu>
    </LpSwap>

    <table v-if="dataTable && hasData && !loading" class="sr-only">
      <caption v-if="title">{{ title }}</caption>
      <tbody>
        <tr v-for="(a, i) in arcs" :key="`${i}-${a.label}`">
          <th scope="row">{{ a.label }}</th>
          <td>{{ fmt(a.value) }}</td>
          <td>{{ pct(a.fraction) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
