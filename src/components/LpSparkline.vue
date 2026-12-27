<script lang="ts">
/** The sparkline's parts, for its `ui` prop, `lpConfig({ ui: { sparkline } })` and `[data-part]` CSS. */
export type SparklinePart = "root" | "loading" | "empty" | "bar" | "area" | "line" | "dot"
</script>

<script setup lang="ts">
/*
 * A trend, inline. No axes, no grid, no legend — just the shape of a series,
 * sized to sit inside a table cell or beside a stat's value.
 *
 * Deliberately NOT LpChart with everything switched off. LpChart answers "what
 * were the values" and pays for it: a ResizeObserver, two scales, a tooltip
 * spring, a context menu. A sparkline answers "up or down", and there are forty
 * of them on a list page — so it measures nothing, observes nothing and holds
 * no state. The viewBox is fixed and the browser scales the path; the geometry
 * is the same `chart.ts` the full chart uses, so a line reads identically in
 * both.
 *
 *   <LpSparkline :data="cpu" />
 *   <LpSparkline :data="load" area tone="danger" :width="72" />
 *   <LpSparkline :data="traffic" area width="full" :height="48" />
 *
 * `width="full"` is the one exception to measuring nothing: the line fills its
 * parent's width, for a card or a panel whose width is not known up front. The
 * svg measures itself (useResizeObserver) and lays the path out in real pixels,
 * so the end dot stays round and bars keep their gaps at any width; before the
 * first measure (a server render) the viewBox stretches to fit instead.
 */
import { paced } from "../composables/motionLevel"
import { computed, ref } from "vue"
import { useResizeObserver } from "../composables/useResizeObserver"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpSkeleton from "./LpSkeleton.vue"
import { sampleValues } from "./chartSkeleton"
import { useSample } from "../composables/useSample"
import { useReveal } from "../composables/useReveal"
import { mixValues, useTween } from "../composables/useTween"
import { useLabels } from "../composables/useLpConfig"
import { useUi, type UiOverrides } from "../composables/useUi"
import { areaPath, extent, linePath, normalise, type Box } from "./chart"
import { toneLook, type ToneName } from "./tone"

/** Wording of the sparkline's states and trend. */
export type SparklineLabels = {
  empty: string
  up: string
  down: string
  flat: string
  latest: string
  loading: string
}

const props = withDefaults(
  defineProps<{
    /** Oldest → newest. `null` breaks the line, as in LpChart. */
    data: (number | null)[]
    /**
     * Rendered width in px. The path scales to it; stroke width does not.
     * `"full"` fills the parent's width instead, measured, so the dot and the
     * bars keep their shape at any width.
     */
    width?: number | "full"
    height?: number
    /** Any CSS colour. Defaults to the brand token. */
    color?: string
    /** Named theme tones, for callers that don't want to spell a var(). */
    tone?: ToneName
    /** Fill under the line. */
    area?: boolean
    /**
     * Bars, one per reading, instead of a line: for counts per bucket (crashes
     * a day, requests a minute), where a line drawn between gappy counts reads
     * as a trend that is not there. Bars start at 0 unless `min` says otherwise.
     */
    bars?: boolean
    /** Curve tension, as in LpChart. 0 draws a polyline. */
    smooth?: number
    /** Dot on the final point — "you are here" on a trend. */
    showLast?: boolean
    /**
     * Pin the vertical range instead of fitting the data. Without it a flat
     * series fills the box with noise, and two sparklines in one column can't
     * be compared: each would be scaled to its own extremes.
     */
    min?: number
    max?: number
    /** Accessible description; falls back to a direction + latest value. */
    ariaLabel?: string
    /**
     * Draw the line on from oldest to newest when it first appears. Turn it off
     * for a table that renders many at once — dozens of simultaneous sweeps
     * read as flicker.
     */
    animate?: boolean
    /**
     * Draw time in ms. The stroke travels at a near-even rate (see
     * `--ease-travel`), so this is roughly how long the line is actually
     * watched being drawn — not a figure mostly spent easing out.
     */
    duration?: number
    /**
     * The series is on its way: a pulsing band the size of the line's own box
     * stands in, so a cell or a stat tile does not change size when the trend
     * arrives, and the line then draws itself in as usual.
     */
    loading?: boolean
    /**
     * Inside a `v-hint` element with no values, a tour step on that hint draws
     * a made-up trend here (no tag: it would not fit inline; the tour card
     * says it is an example). Off: the flat stub shows on the tour too.
     */
    sample?: boolean
    labels?: Partial<SparklineLabels>
    /**
     * Classes for the parts: root (the chart's svg), loading (the pulsing box
     * while `loading`), empty (the flat stub without values), bar (each bar
     * with `bars`), area (the fill under the line), line, dot (the latest
     * value's dot).
     */
    ui?: UiOverrides<SparklinePart>
    /** Right-click menu: Copy value (the latest), Copy all (every reading), then `menuItems`. Default on; false leaves the browser's own. */
    menu?: boolean
    /** The app's actions, below the copies. Given, the sparkline is also a Tab stop, so Shift+F10 reaches them. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { width: 84, height: 24, tone: "brand", smooth: 0.9, animate: true, duration: 900, sample: true, menu: true },
)

const stroke = computed(() => props.color ?? toneLook(props.tone).color)

const UNMEASURED_WIDTH = 84

/*
 * The sweep is held until the svg is actually on screen. Forty of these sit in
 * a list, most of them below the fold; started on mount they would all have
 * finished before the rows carrying them were ever scrolled to.
 */
const { el, revealed } = useReveal({ immediate: () => !props.animate })

const full = computed(() => props.width === "full")
const measured = ref(0)
useResizeObserver(
  () => (full.value ? el.value : null),
  (entry, node) => (measured.value = entry ? entry.contentRect.width : node.getBoundingClientRect().width),
  { immediate: true },
)
const boxWidth = computed(() =>
  typeof props.width === "number" ? props.width : measured.value || UNMEASURED_WIDTH,
)
const stretched = computed(() => full.value && !measured.value)
const cssWidth = computed(() => (full.value ? "100%" : `${boxWidth.value}px`))

// The stub holds the place when there is nothing to draw, so the sample can
// still find the hint it sits in.
const stub = ref<Element | null>(null)
const sampling = useSample(
  computed(() => el.value ?? stub.value),
  () => !props.loading && !props.data.some((v) => v != null),
  () => props.sample,
)

const data = computed(() => (sampling.value ? sampleValues(props.data.length || 12) : props.data))

const series = computed(() => normalise([{ name: "s", data: data.value }]))

/*
 * The path is built in the viewBox's own coordinates and the SVG scales it, so
 * nothing here depends on layout — which is what lets this render identically
 * on the server and in a cell that hasn't been measured yet.
 *
 * Inset by half a stroke so the line's own width can't be clipped at the edges,
 * and by a little more vertically so a peak sitting exactly at the maximum
 * keeps its round cap.
 */
const PAD = 2

const box = computed<Box>(() => ({
  width: boxWidth.value,
  height: props.height,
  left: PAD,
  right: PAD,
  top: PAD,
  bottom: PAD,
}))

const bounds = computed(() => {
  const auto = extent(series.value, false)
  // Bars are lengths from a baseline: the range has to contain 0.
  const min = props.min ?? (props.bars ? Math.min(0, auto.min) : auto.min)
  return { min, max: props.max ?? auto.max }
})

/* `bars`: one rect per reading, a gap of a third of its slot between them. */
const barRects = computed(() => {
  if (!props.bars) return []
  const values = shown.value
  const w = boxWidth.value - PAD * 2
  const h = props.height - PAD * 2
  const slot = w / Math.max(1, values.length)
  const bw = Math.max(1, slot * 0.66)
  // Bars stand on the zero line (heights are 0–1 across min..max), down for negatives.
  const { min, max } = bounds.value
  const zero = Math.min(1, Math.max(0, (0 - min) / (max - min || 1)))
  let last = -1
  values.forEach((v, i) => v != null && (last = i))
  return values.flatMap((v, i) => {
    if (v == null) return []
    const top = Math.max(v, zero)
    const size = Math.max(Math.abs(v - zero), 0.02)
    return [{ x: PAD + slot * i + (slot - bw) / 2, y: PAD + h - top * h, w: bw, h: size * h, i, last: i === last }]
  })
})

/*
 * What is DRAWN: each reading as its height in the box, 0 at the bottom and 1
 * at the top, travelling from the last line to the new one.
 *
 * Heights, not raw values, because the range moves with the data. New values
 * on the old range overshoot the box and old values on the new range redraw the
 * line at another height, and tweening values and range side by side has a
 * blind spot of its own: when the new range collapses (a flat series), values
 * and range shrink in proportion, the line holds its old shape the whole way
 * and then drops on the last frame. Heights are already on the range, so a
 * frame partway is a line partway, whatever happened to the scale.
 */
const heights = computed(() => {
  const { min, max } = bounds.value
  const span = max - min || 1
  return series.value[0].values.map((v) => (v == null ? null : (v - min) / span))
})

const shown = useTween(() => heights.value, mixValues, {
  /*
   * Only a line already on screen morphs. Before it is revealed the draw-on
   * is still to come, and while the loading band or the stub stands in (`el`
   * unset) the line will mount fresh and draw itself in — a morph from
   * readings nobody saw would only blur that entrance.
   */
  enabled: () => props.animate && revealed.value && !!el.value,
})

const geo = computed(() => ({
  min: 0,
  max: 1,
  box: box.value,
  count: shown.value.length,
  banded: false,
}))

const d = computed(() => linePath(shown.value, geo.value, props.smooth))
const fill = computed(() => (props.area ? areaPath(shown.value, geo.value, props.smooth) : ""))

/** Last point that actually has a value — the dot goes there, not on a gap. */
const lastPoint = computed(() => {
  const values = shown.value
  for (let i = values.length - 1; i >= 0; i--) {
    const v = values[i]
    if (v == null) continue
    const w = boxWidth.value - PAD * 2
    const h = props.height - PAD * 2
    return {
      x: values.length <= 1 ? PAD + w / 2 : PAD + (w / (values.length - 1)) * i,
      y: PAD + h - v * h,
    }
  }
  return null
})

const hasData = computed(() => series.value[0].values.some((v) => v != null))

/* A bare <svg> is invisible to a screen reader; say the shape out loud. */
const text = useLabels<SparklineLabels>(
  "sparkline",
  {
    empty: "No data",
    up: "trending up",
    down: "trending down",
    flat: "flat",
    latest: "latest",
    loading: "Loading",
  },
  () => props.labels,
)

const readings = () => props.data.filter((v): v is number => v != null)
const { host, tabindex, mark, ring } = useReadingMenu({
  // A made-up tour trend is nothing to copy.
  menu: () => props.menu && !sampling.value,
  menuItems: () => props.menuItems,
  items: (b) => [
    b.copyItem(String(readings().at(-1) ?? ""), b.labels.value.copyValue),
    b.copyItem(readings().join(", "), b.labels.value.copyAll),
  ],
})

const label = computed(() => {
  if (props.ariaLabel) return props.ariaLabel
  const values = series.value[0].values.filter((v): v is number => v != null)
  if (!values.length) return text.value.empty
  const first = values[0]
  const last = values[values.length - 1]
  const dir = last > first ? text.value.up : last < first ? text.value.down : text.value.flat
  return `${dir}, ${text.value.latest} ${last}`
})

/*
 * Dash-offset reveal: the stroke is dashed with one dash as long as the whole
 * path and the offset animated from that length to zero, so the line appears to
 * be drawn. The dash length only has to be an OVER-estimate — the bounding box
 * diagonal per segment always is — which avoids measuring the path in the DOM
 * and keeps the component render-only, as SSR needs.
 */
const pathLength = computed(() => {
  const n = Math.max(1, data.value.length - 1)
  const segment = Math.hypot((boxWidth.value - PAD * 2) / n, props.height - PAD * 2)
  return Math.ceil(segment * n + 4)
})

const revealStyle = computed(() =>
  props.animate
    ? {
        "--lp-spark-len": `${pathLength.value}`,
        "--lp-spark-dur": `${paced(props.duration)}ms`,
      }
    : undefined,
)

/*
 * Three states, not two: no animation at all (paint it), waiting to be seen
 * (hold it back), and drawing. The waiting state has to be marked on the
 * element, because the animation's own "from" cannot express it — a paused
 * keyframe still needs the dash variables set, and those are exactly what a
 * finished-looking fallback resolves to.
 */
const revealClass = computed(() => (props.animate && !revealed.value ? "lp-spark--waiting" : ""))

const ui = useUi<SparklinePart>(
  "sparkline",
  () => ({
    root: "overflow-visible",
    loading: "shrink-0 items-center align-middle",
    empty: "shrink-0 rounded-pill bg-surface-soft",
    bar: "",
    area: "",
    line: "",
    dot: "",
  }),
  () => props.ui,
)

const gradientId = `lp-spark-${Math.random().toString(36).slice(2, 9)}`
// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// A cross-fade, not LpSwap: both states are exactly width × height, so there
// is no size to ease, and LpSwap's block wrapper would break a sparkline that
// sits inline in a row of text. Attributes fall through to whichever element
// is showing, as they did before.
</script>

<template>
  <Transition
    mode="out-in"
    enter-from-class="opacity-0"
    enter-active-class="transition-opacity duration-fast ease-out motion-reduce:transition-none"
    leave-active-class="transition-opacity duration-fast ease-in motion-reduce:transition-none"
    leave-to-class="opacity-0"
  >
  <!-- The wrapper form of LpSkeleton, so the band pulses with every other
       skeleton on the page; the box itself is the sparkline's own size. -->
  <span
    v-if="loading"
    key="loading"
    :class="[full ? 'flex' : 'inline-flex', ui.loading]"
    data-lp-sparkline
    data-part="loading"
    :style="{ width: cssWidth, height: `${height}px` }"
    role="img"
    :aria-label="text.loading"
    aria-busy="true"
  >
    <LpSkeleton class="flex size-full items-center">
      <span class="lp-skeleton-item block h-1/3 w-full rounded-pill bg-surface-soft" />
    </LpSkeleton>
  </span>
  <svg
    v-else-if="hasData"
    key="line"
    ref="el"
    :inert="sampling || undefined"
    :width="full ? '100%' : width"
    :height="height"
    :viewBox="`0 0 ${boxWidth} ${height}`"
    :preserveAspectRatio="stretched ? 'none' : undefined"
    role="img"
    :aria-label="label"
    :class="[full ? 'block w-full min-w-0' : 'shrink-0', ui.root, ring]"
    :tabindex="tabindex"
    :data-lp-menu-host="mark"
    data-lp-sparkline
    data-part="root"
    @contextmenu="host.onContextMenu"
  >
    <defs v-if="area">
      <linearGradient :id="gradientId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" :stop-color="stroke" stop-opacity="0.3" />
        <stop offset="100%" :stop-color="stroke" stop-opacity="0.02" />
      </linearGradient>
    </defs>

    <!--
      The line DRAWS ITSELF from oldest to newest, and the fill and the end dot
      arrive behind it.

      A trend has a direction, and a sparkline that simply appears states a
      shape without it. Stroking it left to right replays the reading order the
      data already has — and in a list of them, the eye is drawn to the row that
      just refreshed. `animate: false` for a table that renders dozens at once,
      where the sweep would read as flicker rather than as arrival.
    -->
    <template v-if="bars">
      <rect
        v-for="b in barRects"
        :key="b.i"
        :x="b.x"
        :y="b.y"
        :width="b.w"
        :height="b.h"
        rx="1"
        :fill="stroke"
        :opacity="b.last ? 1 : 0.7"
        class="lp-spark__dot"
        :class="[revealClass, ui.bar]"
        :style="revealStyle"
        data-part="bar"
      />
    </template>
    <path
      v-if="area && !bars"
      :d="fill"
      :fill="`url(#${gradientId})`"
      class="lp-spark__area"
      :class="[revealClass, ui.area]"
      data-part="area"
      :style="revealStyle"
    />
    <path
      v-if="!bars"
      :d="d"
      fill="none"
      :stroke="stroke"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      vector-effect="non-scaling-stroke"
      class="lp-spark__line"
      :class="[revealClass, ui.line]"
      data-part="line"
      :style="revealStyle"
    />
    <!-- The end marker stays drawn and fades when `showLast` is switched. The
         fade is on a group around it: the dot's own opacity belongs to its
         entrance animation, which would hold it over a class. -->
    <g
      v-if="lastPoint && !bars"
      class="transition-opacity duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
      :class="showLast ? '' : 'opacity-0'"
    >
      <circle
        :cx="lastPoint.x"
        :cy="lastPoint.y"
        r="2"
        :fill="stroke"
        class="lp-spark__dot"
        :class="[revealClass, ui.dot]"
        data-part="dot"
        :style="revealStyle"
      />
    </g>
    <!-- The menu's anchor is HTML, so it waits in the document's body rather than inside the SVG. -->
    <Teleport v-if="host.wanted.value && el" :to="el.ownerDocument.body"><LazyMenu v-bind="host.props" /></Teleport>
  </svg>

  <!-- Keeps the row's rhythm when a machine has reported nothing yet. -->
  <span
    v-else
    key="empty"
    ref="stub"
    :class="[full ? 'block' : 'inline-block', ui.empty]"
    data-lp-sparkline
    data-part="empty"
    :style="{ width: cssWidth, height: '2px' }"
    role="img"
    :aria-label="label"
  />
  </Transition>
</template>

<style>
/*
 * Unscoped and namespaced: the reveal is driven by CSS variables the component
 * sets inline, and keyframes cannot live in a scoped block that the animated
 * element may not carry the attribute for.
 *
 * Only elements that were given the variables animate — `animate: false` omits
 * them, the `var()` fallbacks resolve to a finished state, and nothing moves.
 *
 * `--waiting` is the third state: the element is on the page but has not been
 * scrolled to, so it is held at the animation's first frame. It cannot simply
 * be left un-animated, because that is indistinguishable from finished.
 */
.lp-spark__line {
  stroke-dasharray: var(--lp-spark-len, none);
  stroke-dashoffset: 0;
  animation: lp-spark-draw var(--lp-spark-dur, 0ms) var(--ease-travel) both;
}

.lp-spark__area,
.lp-spark__dot {
  /* Behind the line: the fill and the end marker belong to a line that has
     already been drawn, so they fade in over its last third. */
  animation: lp-spark-fade var(--lp-spark-dur, 0ms) ease both;
}

.lp-spark--waiting.lp-spark__line {
  stroke-dashoffset: var(--lp-spark-len, 0);
  animation: none;
}

.lp-spark--waiting.lp-spark__area,
.lp-spark--waiting.lp-spark__dot {
  opacity: 0;
  animation: none;
}

@keyframes lp-spark-draw {
  from {
    stroke-dashoffset: var(--lp-spark-len, 0);
  }
}

@keyframes lp-spark-fade {
  0%,
  60% {
    opacity: 0;
  }
}

/* On paper the line is whole, however far its drawing has got. */
@media print {
  .lp-spark__line.lp-spark__line {
    animation: none;
    stroke-dashoffset: 0;
  }
  .lp-spark__area.lp-spark__area,
  .lp-spark__dot.lp-spark__dot {
    animation: none;
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .lp-spark__line,
  .lp-spark__area,
  .lp-spark__dot {
    animation: none;
  }
}
</style>
