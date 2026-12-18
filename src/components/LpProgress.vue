<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The progress's parts, for its `ui` prop, `lpConfig({ ui: { progress } })` and `[data-part]` CSS. */
export type ProgressPart = "root" | "header" | "title" | "caption" | "track" | "fill" | "segment" | "legend" | "svg" | "ringTrack" | "ringFill" | "label" | "ascii"

/** One part of a bar of several values (LpProgress `segments`). */
export interface ProgressSegment {
  /** Its share, out of the bar's `max`. */
  value: number
  /** Its colour: any tone name, or `track` for a part drawn as the empty rail (a step still to come). */
  tone?: ToneName | "track"
  /** What it is: in the legend under the bar, its tooltip and what a screen reader hears. */
  label?: string
  /** Marks the part being worked on (the question now asked): it is outlined and carries `aria-current`. */
  current?: boolean
  /** Identity across updates, when parts come and go. Defaults to the index. */
  key?: string | number
}
</script>

<script setup lang="ts">
/*
 * One determinate value, drawn as a bar or as a ring. Both are the same data —
 * a fraction of a whole — so they live in one component rather than two: a
 * caller switching a KPI tile from a bar to a dial changes `variant`, not which
 * component it imports.
 *
 * The ring is the bar wrapped into a circle: same tones, same clamping, same
 * reka ProgressRoot underneath (so assistive tech reads a progressbar with a
 * value either way).
 */
import { clamp } from "../composables/clamp"
import { ProgressIndicator, ProgressRoot } from "reka-ui"
import { computed, type FunctionalComponent } from "vue"
import { useLook } from "../looks/look"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useRevealedValue } from "../composables/useRevealedValue"
import LpNumberFlow from "./LpNumberFlow.vue"
import { capacityThresholds, METER_HEADER, METER_TRACK, meterFraction, toneAt } from "./meter"
import { toneLook, type ToneName } from "./tone"
import LpTooltip from "./LpTooltip.vue"

/* A part without a label has no tooltip to stand up: it renders bare. */
const Bare: FunctionalComponent = (_, { slots }) => slots.default?.()

const props = withDefaults(
  defineProps<{
    value?: number
    max?: number
    /**
     * `"auto"` colours by how full the bar is — calm up to `warnAt`, accent
     * past it, danger past `dangerAt`.
     *
     * A gauge of a finite resource (disk, memory, quota) means something
     * different at 92% than at 12%, and consumers were each re-deriving that
     * with their own palette — which also put raw colours back into components
     * the theme can no longer reach.
     *
     * Any of the kit's tone names works (tone.ts): `success`/`warning` read the
     * same as `action`/`accent`.
     */
    tone?: ToneName | "auto"
    /** `auto` tone: the fill fraction, 0–1, where the bar turns accent. */
    warnAt?: number
    /** `auto` tone: the fill fraction, 0–1, where it turns danger. */
    dangerAt?: number
    /**
     * Bar only: a name for what is being measured, printed above the bar. With
     * `caption` it forms the "CPU … 42%" header a usage row wants.
     */
    title?: string
    /**
     * Bar only: the reading, printed opposite `title`. `true` prints the
     * rounded percentage; a string says it in the units that matter
     * ("23 GB / 64 GB"), which a percentage alone cannot.
     */
    caption?: boolean | string
    /**
     * `bar` (default) fills horizontally; `ring` draws a dial; `ascii` prints
     * the bar as monospace block characters, `████▌░░░`, for terminal-styled
     * pages and logs where a drawn bar would look out of place.
     */
    variant?: "bar" | "ring" | "ascii"
    /** Ascii only: how many character cells the bar is wide. */
    cells?: number
    /** Ring only: outer diameter in px. */
    size?: number
    /** Ring only: stroke width in px. */
    thickness?: number
    /**
     * Ring only: print the rounded percentage in the middle. Pass a string to
     * label it with something else ("12.4k", "3/8") — the ring shows progress,
     * the caption says what it is progress of.
     */
    label?: boolean | string
    /**
     * Grow from empty on first render instead of appearing already filled.
     *
     * A dial that arrives complete states a fact; one that fills shows a
     * quantity being measured, and the eye follows the sweep to where it stops —
     * which is the number the tile is actually about. Both variants already ease
     * every later change, so this only concerns the first paint.
     */
    animateOnMount?: boolean
    /** How long the fill takes, in ms. The counter in a ring matches it. */
    duration?: number
    /**
     * Bar only: several values in one bar instead of `value`, each its own
     * colour: stacked (disk use by kind) or, with `gapped`, a track of steps
     * (a quiz's answers: right, wrong, the current one, the ones to come).
     * They fill in order, out of `max`; `caption: true` reads their sum.
     */
    segments?: ProgressSegment[]
    /** With `segments`: a gap between parts, each its own rounded piece. */
    gapped?: boolean
    /** With `segments`: a legend under the bar (a dot, the label, the value) for the parts that have a label. Default on when any has one. */
    legend?: boolean
    /**
     * Classes per part: root, header (title and figure above a bar), title,
     * caption (the figure), track (the bar's rail; the root itself for a bare
     * bar), fill (the bar's fill), svg (the ring's drawing), ringTrack and
     * ringFill (its circles), label (the figure inside a ring), ascii (the
     * bracketed text bar), segment (one of `segments`), legend (the row under
     * a bar of segments).
     */
    ui?: UiOverrides<ProgressPart>
  }>(),
  {
    value: 0,
    max: 100,
    tone: "brand",
    size: 44,
    thickness: 4,
    cells: 20,
    animateOnMount: true,
    // A resource is comfortable well past half, uncomfortable in the last
    // fifth, and urgent in the last tenth — the thresholds a capacity gauge is
    // read against, rather than an even split of the range.
    warnAt: 0.8,
    dangerAt: 0.9,
    // Slower than the kit's `slow` step: a gauge filling is content, not state
    // feedback, and at 320ms the sweep was over before it was noticed.
    duration: 900,
    legend: undefined,
    caption: undefined,
  },
)

/* The variant asked for, else the look's (the pixel look's ascii bar), else a bar. */
const look = useLook()
const variant = computed(() => props.variant ?? look.value.progress ?? "bar")

/*
 * The arc and the counter are driven by ONE animated value rather than by two
 * animations of the same length.
 *
 * Matching their durations is not enough: a CSS transition and LpNumberFlow's
 * own easing decelerate on different curves, so the ring ran ahead of the
 * figure through the middle of the sweep — and shortening one merely moved the
 * gap to the other end. Interpolating here and handing both the same number
 * keeps them exactly level, because there is only one number.
 */
/* The sum of the parts: what a bar of `segments` reads as, and what its sweep runs to. */
const segmentTotal = computed(() => (props.segments ?? []).reduce((sum, part) => sum + Math.max(0, part.value || 0), 0))

const { el: revealAnchor, shown } = useRevealedValue(() => (props.segments ? segmentTotal.value : props.value), {
  animateOnMount: () => props.animateOnMount,
  duration: () => props.duration,
})

/*
 * The sweep starts when the ring is looked at, not when it is built. A row of
 * these on a dashboard mounts all at once; started on mount, every one below
 * the fold is already sitting at its final value by the time it is scrolled to,
 * and the sweep — the whole point of a ring filling up — is never seen.
 *
 * reka's ProgressRoot is a component, so the ref holds an instance; take its
 * host element to observe.
 */
const bindReveal = (instance: unknown) => {
  revealAnchor.value = (instance as { $el?: Element } | null)?.$el ?? null
}

// A zero or missing max (no quota known yet) reads as empty, not as NaN%.
const pct = computed(() => {
  const ratio = props.max > 0 ? (shown.value / props.max) * 100 : 0
  return Number.isFinite(ratio) ? clamp(ratio, 0, 100) : 0
})

/*
 * The tone actually painted. `auto` reads the fill against the capacity scale
 * LpGauge and LpQuota use (meter.ts), so a bar and a gauge showing one disk
 * turn amber at the same point; every other value passes straight through.
 *
 * Thresholds are compared against the TARGET, not the animated position, so a
 * bar does not change colour partway through its own sweep — it fills in the
 * colour its reading warrants.
 */
const paintedTone = computed(() => {
  if (props.tone !== "auto") return toneLook(props.tone)
  const fraction = meterFraction(props.value, 0, props.max)
  return toneLook(toneAt(fraction, capacityThresholds(0, 1, props.warnAt, props.dangerAt)))
})

const captionText = computed(() => {
  if (props.caption === undefined || props.caption === false) return ""
  return typeof props.caption === "string" ? props.caption : `${Math.round(pct.value)}%`
})

/*
 * The parts' widths. They grow together with the one animated value: each is
 * its share times how far the sweep has come, so a bar of parts fills from the
 * start as a single bar does, and an update eases every part at once.
 */
const segmentParts = computed(() => {
  const parts = props.segments ?? []
  const total = segmentTotal.value
  const reveal = total > 0 ? clamp(shown.value / total, 0, 1) : 1
  let used = 0
  return parts.map((part, index) => {
    const share = props.max > 0 ? (Math.max(0, part.value || 0) / props.max) * 100 : 0
    const width = clamp(share, 0, Math.max(0, 100 - used))
    used += width
    const track = part.tone === "track"
    return {
      key: part.key ?? index,
      part,
      width: width * reveal,
      bg: track ? "bg-surface-soft" : toneLook(part.tone ?? "brand").bg,
      color: track ? "var(--color-surface-soft)" : toneLook(part.tone ?? "brand").color,
    }
  })
})
const showLegend = computed(() => props.legend ?? (props.segments ?? []).some((part) => part.label))
const segmentText = computed(() =>
  (props.segments ?? [])
    .filter((part) => part.label)
    .map((part) => `${part.label}: ${part.value}`)
    .join(", ") || undefined,
)
const segmentCaption = computed(() => {
  if (props.caption === undefined || props.caption === false) return ""
  if (typeof props.caption === "string") return props.caption
  return props.max > 0 ? `${Math.round(clamp((segmentTotal.value / props.max) * 100, 0, 100))}%` : "0%"
})

/*
 * The arc is drawn by dashing the circumference: one dash as long as the filled
 * fraction, one gap covering the rest. Rotated -90° so it starts at twelve
 * o'clock, which is where a dial is read from.
 */
const radius = computed(() => (props.size - props.thickness) / 2)
const circumference = computed(() => 2 * Math.PI * radius.value)

/*
 * Round caps add half a stroke at each end, so a nearly-full arc closes its own
 * gap and 97% renders as a solid ring — indistinguishable from done. Hold the
 * arc short of the seam unless the value really is complete.
 */
const dash = computed(() => {
  const full = circumference.value
  const raw = (pct.value / 100) * full
  if (pct.value >= 100) return full
  return Math.min(raw, full - props.thickness * 1.5)
})

const BAR_TRACK = `${METER_TRACK} overflow-hidden`

/*
 * The ascii bar fills in eighths of a cell with the partial block glyphs, so it
 * moves smoothly through the shared animated value instead of jumping a whole
 * character at a time. Built from `pct`, the same number the other variants
 * read, so it eases and reveals exactly like them.
 */
const EIGHTHS = ["", "▏", "▎", "▍", "▌", "▋", "▊", "▉"]
const ascii = computed(() => {
  const cells = Math.max(1, Math.round(props.cells))
  const eighths = Math.round((pct.value / 100) * cells * 8)
  const full = Math.floor(eighths / 8)
  const part = full < cells ? EIGHTHS[eighths % 8] : ""
  return { fill: "█".repeat(full) + part, rest: "░".repeat(Math.max(0, cells - full - (part ? 1 : 0))) }
})

/*
 * The consumer's class lands on whichever element is the outside of the
 * progress: the ring, the header wrapper, or the bare bar. `h-2` on a bare bar
 * or `w-40` on a titled one then replaces the default instead of racing it.
 */
const ui = useUi<ProgressPart>(
  "progress",
  () => ({
    root:
      variant.value === "ring"
        ? "relative inline-flex shrink-0 items-center justify-center"
        : variant.value === "ascii"
          ? "inline-flex max-w-full items-center gap-2 font-mono text-xs"
          : props.title || captionText.value
            ? "flex w-full flex-col gap-1"
            : "",
    header: `${METER_HEADER} gap-2 text-xs`,
    title: "text-muted",
    caption: "font-mono tabular-nums text-muted-strong",
    track: BAR_TRACK,
    fill: "h-full rounded-pill transition-colors duration-medium",
    svg: "-rotate-90",
    ringTrack: "",
    ringFill: "",
    label: "absolute font-mono text-[11px] font-medium text-ink",
    ascii: "whitespace-pre leading-none",
    segment: `h-full min-w-0 shrink-0 transition-[width,background-color] duration-medium ease-(--ease-emphasized) motion-reduce:transition-none ${props.gapped ? "rounded-pill" : ""}`,
    legend: "flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted",
  }),
  () => props.ui,
)
// A bare bar is its own track: one element, as it has always been.
const bareBar = computed(() => variant.value !== "ring" && variant.value !== "ascii" && !(props.title || captionText.value))
const { class: rootClass, attrs: rest } = useMergedAttrs(() => (bareBar.value ? mergeClass(ui.value.track, ui.value.root) : ui.value.root))

/* A string label is verbatim — it isn't a number and has nothing to count. */
const staticCaption = computed(() =>
  typeof props.label === "string" ? props.label : null,
)
// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// Wrapped only when there is a header to carry. A bare bar stays the single
// element it has always been, so an existing caller's layout is untouched.
</script>

<template>
  <div v-if="segments && variant !== 'ring' && variant !== 'ascii'" :class="mergeClass('flex w-full flex-col gap-1.5', ui.root)" data-lp-progress data-lp-progress-segments data-part="root" v-bind="rest">
    <div v-if="title || segmentCaption" :class="ui.header" data-part="header">
      <span :class="ui.title" data-part="title">{{ title }}</span>
      <span :class="ui.caption" data-part="caption">{{ segmentCaption }}</span>
    </div>
    <ProgressRoot
      :ref="bindReveal"
      :model-value="segmentTotal"
      :max="max"
      :get-value-text="() => segmentText"
      :class="[ui.track, 'flex', gapped ? 'gap-1 overflow-visible bg-transparent' : '']"
      data-part="track"
    >
      <component
        :is="seg.part.label ? LpTooltip : Bare"
        v-for="seg in segmentParts"
        :key="seg.key"
        v-bind="seg.part.label ? { content: `${seg.part.label}: ${seg.part.value}` } : {}"
      >
        <span
          :class="[ui.segment, seg.bg, seg.part.current ? 'ring-2 ring-ring ring-offset-1 ring-offset-surface' : '']"
          :style="{ width: gapped ? `calc(${seg.width}% - ${(segmentParts.length - 1) / segmentParts.length} * 0.25rem)` : `${seg.width}%` }"
          :aria-current="seg.part.current ? 'step' : undefined"
          :data-tone="seg.part.tone ?? 'brand'"
          data-part="segment"
        />
      </component>
    </ProgressRoot>
    <ul v-if="showLegend" :class="ui.legend" data-part="legend">
      <li v-for="seg in segmentParts.filter((s) => s.part.label)" :key="seg.key" class="inline-flex items-center gap-1.5">
        <span class="size-2 shrink-0 rounded-full" :class="seg.bg" aria-hidden="true" />
        <span>{{ seg.part.label }}</span>
        <span class="font-mono tabular-nums text-muted-strong">{{ seg.part.value }}</span>
      </li>
    </ul>
  </div>

  <ProgressRoot
    v-else-if="variant === 'ring'"
    :ref="bindReveal"
    :model-value="value"
    :max="max"
    :class="rootClass"
    :style="{ width: `${size}px`, height: `${size}px` }"
    data-lp-progress
    data-part="root"
    v-bind="rest"
  >
    <svg :width="size" :height="size" :class="ui.svg" data-part="svg">
      <circle
        :cx="size / 2"
        :cy="size / 2"
        :r="radius"
        :class="ui.ringTrack || undefined"
        data-part="ringTrack"
        fill="none"
        stroke="var(--color-surface-soft)"
        :stroke-width="thickness"
      />
      <circle
        :cx="size / 2"
        :cy="size / 2"
        :r="radius"
        fill="none"
        :stroke="paintedTone.color"
        :stroke-width="thickness"
        :class="ui.ringFill || undefined"
        data-part="ringFill"
        stroke-linecap="round"
        :stroke-dasharray="`${dash} ${circumference - dash}`"
      />
    </svg>
    <!-- Reads the same interpolated value as the arc — no animation of its own,
         or the two would drift apart again. -->
    <span
      v-if="label !== false && label !== undefined"
      :class="ui.label"
      data-part="label"
    >
      <template v-if="staticCaption">{{ staticCaption }}</template>
      <LpNumberFlow
        v-else
        :value="pct"
        suffix="%"
        :duration="0"
        :animate-on-mount="false"
        :style="{ '--lp-nf-spin': '90ms' }"
      />
    </span>
  </ProgressRoot>

  <ProgressRoot
    v-else-if="variant === 'ascii'"
    :ref="bindReveal"
    :model-value="value"
    :max="max"
    :class="rootClass"
    data-lp-progress
    data-part="root"
    v-bind="rest"
  >
    <span v-if="title" :class="ui.title" data-part="title">{{ title }}</span>
    <span :class="ui.ascii" aria-hidden="true" data-part="ascii"><span class="text-muted">[</span><span class="transition-colors duration-medium" :style="{ color: paintedTone.color }">{{ ascii.fill }}</span><span class="text-muted/40">{{ ascii.rest }}</span><span class="text-muted">]</span></span>
    <span v-if="captionText" :class="ui.caption" data-part="caption">{{ captionText }}</span>
  </ProgressRoot>

  <div v-else-if="title || captionText" :class="rootClass" data-lp-progress data-part="root" v-bind="rest">
    <div :class="ui.header" data-part="header">
      <span :class="ui.title" data-part="title">{{ title }}</span>
      <!-- Tabular, so a figure ticking upward doesn't shuffle its own width. -->
      <span :class="ui.caption" data-part="caption">{{ captionText }}</span>
    </div>
    <ProgressRoot
      :ref="bindReveal"
      :model-value="value"
      :max="max"
      :class="ui.track"
      data-part="track"
    >
      <ProgressIndicator
        :class="[ui.fill, paintedTone.bg]"
        data-part="fill"
        :style="{ width: `${pct}%` }"
      />
    </ProgressRoot>
  </div>

  <ProgressRoot
    v-else
    :ref="bindReveal"
    :model-value="value"
    :max="max"
    :class="rootClass"
    data-lp-progress
    data-part="root"
    v-bind="rest"
  >
    <ProgressIndicator
      :class="[ui.fill, paintedTone.bg]"
      data-part="fill"
      :style="{ width: `${pct}%` }"
    />
  </ProgressRoot>
</template>
