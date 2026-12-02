<script lang="ts">
// The consumer's `class` is merged into the root's own rather than appended to
// it, so opt out of the automatic pass-through that would add it unmerged.
export default { inheritAttrs: false }

/** The gauge's parts, for its `ui` prop, `lpConfig({ ui: { gauge } })` and `[data-part]` CSS. */
export type GaugePart = "root" | "dial" | "svg" | "track" | "fill" | "notch" | "center" | "value" | "unit" | "label" | "range" | "min" | "max"
</script>

<script setup lang="ts">
/*
 * One reading within a range, drawn as a dial: CPU load, disk use, a score.
 *
 * Not a variant of LpProgress's ring, though both draw an arc. The ring is
 * progress toward done: it starts at zero, closes into a circle at 100 and has
 * no idea what the number means. A gauge is a reading on a scale: it has a
 * floor that need not be zero, steps along the way where the reading changes
 * meaning (the threshold notches), and a sweep with a visible start and end so
 * the eye can tell low from high without reading the figure. Folding that into
 * the ring would grow it a second set of props that only apply in one variant.
 * The arithmetic both need (fraction of a range, tone at a reading) lives in
 * meter.ts and is shared rather than copied.
 */
import { computed } from "vue"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useLabels } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useRevealedValue } from "../composables/useRevealedValue"
import LpCollapse from "./LpCollapse.vue"
import LpNumberFlow from "./LpNumberFlow.vue"
import LpRollingText from "./LpRollingText.vue"
import { lerp, useTween } from "../composables/useTween"
import {
  arcPath,
  capacityThresholds,
  GAUGE_SWEEP,
  meterFraction,
  polar,
  toneAt,
  type MeterThreshold,
  type MeterTone,
} from "./meter"
import { toneLook } from "./tone"

export type GaugeLabels = {
  /** Appended to the spoken value when the reading is in a warning step. */
  warning: string
  /** Appended to the spoken value when the reading is in a danger step. */
  danger: string
}

const props = withDefaults(
  defineProps<{
    value: number
    min?: number
    max?: number
    /**
     * Steps of the scale, in the gauge's own units: from each `at` upward the
     * arc takes that tone. Unset, the capacity scale applies (warning from 80%
     * of the range, danger from 90%), which is what a resource gauge wants. A
     * score where higher is better lists its own steps:
     * `[{ at: 0, tone: 'danger' }, { at: 50, tone: 'warning' }, { at: 80, tone: 'ok' }]`.
     */
    thresholds?: MeterThreshold[]
    /**
     * A fixed tone instead of the scale. For a gauge whose reading is neither
     * good nor bad (a temperature, a position), where colouring it by
     * thresholds would invent a judgement.
     */
    tone?: MeterTone
    /** What is measured, printed under the figure ("CPU", "Disk"). Also the accessible name. */
    label?: string
    /** Printed after the figure, smaller ("%", "°C", "ms"). */
    unit?: string
    /** Decimal places of the figure. */
    decimals?: number
    /**
     * Says the figure differently ("1.2k", "3/8"). Overrides `decimals`; the
     * figure still rolls, since the formatted string is what LpNumberFlow animates.
     */
    format?: (value: number) => string
    /** `semi` (default) sweeps across the top; `full` is a 270° dial open at the bottom. */
    variant?: "semi" | "full"
    /** Width in px. The height follows from the shape. */
    size?: number
    /** Arc thickness in px. Defaults to a share of `size`. */
    thickness?: number
    /** Print `min` and `max` under the ends of the arc. On by default for `semi`, where they sit naturally. */
    showRange?: boolean
    /** Notch the track where each threshold starts, so the reader sees how far the next step is. */
    showThresholds?: boolean
    /**
     * Sweep up from the floor when first seen, instead of appearing already
     * at the reading. Later changes always ease from where the needle is.
     */
    animateOnMount?: boolean
    /** Sweep length in ms, shared by the arc and the figure. */
    duration?: number
    locale?: string
    labels?: Partial<GaugeLabels>
    /**
     * Classes per part: root, dial (the box around the arc), svg, track (the
     * empty arc), fill (the arc up to the value), notch (a threshold mark),
     * center (the figure's box in the bowl), value (the figure), unit, label,
     * range (the row under the arc), min and max (its ends).
     */
    ui?: UiOverrides<GaugePart>
    /** Right-click menu: Copy value (the figure and its unit), then `menuItems`. Default on; false leaves the browser's own. */
    menu?: boolean
    /** The app's actions, below Copy. Given, the gauge is also a Tab stop, so Shift+F10 reaches them. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  {
    menu: true,
    min: 0,
    max: 100,
    decimals: 0,
    variant: "semi",
    size: 160,
    showRange: undefined,
    showThresholds: true,
    animateOnMount: true,
    // Same as LpProgress: a gauge filling is content, and at the kit's
    // `slow` step the sweep is over before it is noticed.
    duration: 900,
  },
)

const text = useLabels<GaugeLabels>("gauge", { warning: "warning", danger: "critical" }, () => props.labels)
const locale = useLocale(() => props.locale)

/*
 * One animated number drives both the arc and the figure, as in LpProgress:
 * two animations of the same length still drift apart through the middle,
 * because they ease on different curves.
 */
const { el: revealAnchor, shown } = useRevealedValue(() => props.value, {
  from: () => props.min,
  animateOnMount: () => props.animateOnMount,
  duration: () => props.duration,
})

const steps = computed(() => props.thresholds ?? capacityThresholds(props.min, props.max))

/*
 * The tone follows the TARGET, not the sweeping value, so the arc does not
 * flash through amber on its way down from red: it travels in the colour its
 * reading warrants.
 */
const paintedTone = computed<MeterTone>(() => props.tone ?? toneAt(props.value, steps.value))

const thick = computed(() => props.thickness ?? Math.max(4, Math.round(props.size * 0.075)))
// Threshold notches sit just outside the arc, so the arc gives up their room.
const NOTCH = 5

/*
 * The shape travels between its two forms instead of being redrawn in the
 * new one. `full` is how far the dial is along the way from the semicircle
 * (0) to the 270° dial (1), and `room` is the space kept outside the arc for
 * the notches: switching `variant` opens the arc round and grows the box, and
 * switching `showThresholds` lets the arc swell into the notches' room or
 * shrink back from it, while the notches themselves fade.
 */
const geometry = useTween(
  () => ({ full: props.variant === "full" ? 1 : 0, room: props.showThresholds ? NOTCH : 0 }),
  (from, to, t) => ({ full: lerp(from.full, to.full, t), room: lerp(from.room, to.room, t) }),
  { equal: (a, b) => a.full === b.full && a.room === b.room },
)
const sweep = computed<[number, number]>(() => {
  const f = geometry.value.full
  return [lerp(GAUGE_SWEEP.semi[0], GAUGE_SWEEP.full[0], f), lerp(GAUGE_SWEEP.semi[1], GAUGE_SWEEP.full[1], f)]
})
const radius = computed(() => (props.size - thick.value) / 2 - geometry.value.room)
const cx = computed(() => props.size / 2)
const cy = computed(() => props.size / 2)
// A semicircle needs only its top half plus the round caps hanging below the
// ends; the full dial needs the square.
const height = computed(() =>
  lerp(Math.ceil(cy.value + thick.value / 2), props.size, geometry.value.full),
)
// The figure rests on the semicircle's baseline and in the middle of the dial;
// between the two it travels as the box grows.
const centerAt = computed(() => `${lerp(100, 50, geometry.value.full)}%`)

const track = computed(() => arcPath(cx.value, cy.value, radius.value, sweep.value[0], sweep.value[1]))
const fraction = computed(() => meterFraction(shown.value, props.min, props.max))

/*
 * The value arc is the track path dashed to length, with `pathLength` so the
 * dash is a plain share of 1000 whatever the radius. At zero a round-capped
 * zero-length dash still draws a dot, so the arc hides instead.
 */
const dash = computed(() => `${(fraction.value * 1000).toFixed(2)} 1000`)

// Laid out whether shown or not, so switching `showThresholds` fades them in
// place (NOTCH_FADE) rather than popping them.
const notches = computed(() => {
  const [from, to] = sweep.value
  const inner = radius.value + thick.value / 2 + 1.5
  const outer = inner + NOTCH - 1
  return steps.value
    .filter((s) => s.at > props.min && s.at < props.max)
    .map((s) => {
      const deg = from + (to - from) * meterFraction(s.at, props.min, props.max)
      const a = polar(cx.value, cy.value, inner, deg)
      const b = polar(cx.value, cy.value, outer, deg)
      return { key: `${s.at}-${s.tone}`, a, b, color: toneLook(s.tone).color }
    })
})

const rangeShown = computed(() => props.showRange ?? props.variant === "semi")
// How the range ends come and go beside a label. Written out whole so the app's Tailwind sees it.
const FADE = "transition-opacity duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
const NOTCH_FADE = "transition-opacity duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none"

const formatter = computed(() => {
  if (props.format) return props.format
  const nf = new Intl.NumberFormat(locale.value, {
    minimumFractionDigits: props.decimals,
    maximumFractionDigits: props.decimals,
  })
  return (v: number) => nf.format(v)
})

const reading = computed(() => `${formatter.value(props.value)}${props.unit ? ` ${props.unit}` : ""}`)
const valueText = computed(() => {
  const tone = paintedTone.value
  return tone === "warning" || tone === "danger" ? `${reading.value}, ${text.value[tone]}` : reading.value
})

const { host, tabindex, mark, ring } = useReadingMenu({
  yields: false,
  menu: () => props.menu,
  menuItems: () => props.menuItems,
  title: () => props.label,
  items: (b) => [b.copyItem(reading.value, b.labels.value.copyValue)],
})

const ui = useUi<GaugePart>(
  "gauge",
  () => ({
    root: "relative inline-flex shrink-0 flex-col items-center",
    dial: "relative",
    svg: "overflow-visible",
    track: "",
    fill: "transition-[stroke] duration-(--duration-slow) ease-(--ease-emphasized) motion-reduce:transition-none",
    notch: "",
    center: "pointer-events-none absolute inset-x-0 flex flex-col items-center leading-none",
    value: "flex items-baseline gap-0.5 font-mono font-semibold text-ink",
    unit: "text-[0.55em] font-medium text-muted",
    label: "text-xs text-muted",
    range: "mt-1 grid w-full grid-cols-[1fr_auto_1fr] items-baseline gap-2 text-[11px] text-muted",
    min: "font-mono tabular-nums",
    max: "text-right font-mono tabular-nums",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
const figureSize = computed(() => `${Math.max(14, Math.round(props.size * 0.19))}px`)
</script>

<template>
  <div
    :ref="(el) => (revealAnchor = el as Element | null)"
    role="meter"
    :aria-valuenow="value"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :aria-valuetext="valueText"
    :aria-label="label"
    :class="[rootClass, ring]"
    :style="{ width: `${size}px` }"
    :tabindex="tabindex"
    :data-lp-menu-host="mark"
    v-bind="rest"
    data-lp-gauge
    data-part="root"
    @contextmenu="host.onContextMenu"
  >
    <div :class="ui.dial" data-part="dial">
      <svg
        :width="size"
        :height="height"
        :viewBox="`0 0 ${size} ${height}`"
        :class="ui.svg"
        aria-hidden="true"
        data-part="svg"
      >
        <path
          :d="track"
          :class="ui.track || undefined"
          data-part="track"
          fill="none"
          stroke="var(--color-surface-soft)"
          :stroke-width="thick"
          stroke-linecap="round"
        />
        <path
          :d="track"
          fill="none"
          pathLength="1000"
          :stroke="toneLook(paintedTone).color"
          :stroke-width="thick"
          stroke-linecap="round"
          :stroke-dasharray="dash"
          :opacity="fraction > 0.0005 ? 1 : 0"
          :class="ui.fill"
          data-part="fill"
        />
        <line
          v-for="n in notches"
          :key="n.key"
          :x1="n.a.x"
          :y1="n.a.y"
          :x2="n.b.x"
          :y2="n.b.y"
          :stroke="n.color"
          :class="[ui.notch, NOTCH_FADE, showThresholds ? '' : 'opacity-0']"
          data-part="notch"
          stroke-width="2"
          stroke-linecap="round"
        />
      </svg>

      <!-- The figure sits in the bowl of the arc: on its baseline for the
           semicircle, in the middle for the dial (centerAt). -->
      <div
        :class="ui.center"
        :style="{ top: centerAt, translate: `0 -${centerAt}` }"
        data-part="center"
      >
        <span :class="ui.value" :style="{ fontSize: figureSize }" data-part="value">
          <LpNumberFlow
            :value="shown"
            :decimals="decimals"
            :format="format"
            :locale="locale"
            :duration="0"
            :animate-on-mount="false"
            :style="{ '--lp-nf-spin': '90ms' }"
          />
          <span v-if="unit" :class="ui.unit" data-part="unit">{{ unit }}</span>
        </span>
        <!-- Folds in under the figure as the dial opens round, and away as it
             closes to a semicircle, where the label moves to the row below. -->
        <LpCollapse :open="!!label && variant === 'full'">
          <span :class="[ui.label, 'block pt-1']" data-part="label">
            <LpRollingText :value="label ?? ''" />
          </span>
        </LpCollapse>
      </div>
    </div>

    <!-- Under a semicircle the label shares the baseline row with the range
         ends rather than stacking under the figure inside the bowl: a small
         gauge has no room for both there, and the figure ran into the arc. -->
    <!-- The row folds away and back when `showRange` is switched with no label
         to keep it; beside a label the two ends fade instead. -->
    <LpCollapse :open="!!(rangeShown || (label && variant === 'semi'))" class="w-full">
    <div
      :class="ui.range"
      data-part="range"
      :style="{ paddingInline: `${Math.max(0, cx - radius - thick / 2)}px` }"
    >
      <span :class="[ui.min, FADE, rangeShown ? '' : 'opacity-0']" aria-hidden="true" data-part="min">{{ formatter(min) }}</span>
      <!-- Fades rather than vanishing when the dial takes the label in, so a
           row that folds away with it does not lose its word first. -->
      <span
        :class="[ui.label, 'truncate', FADE, variant === 'semi' ? '' : 'opacity-0']"
        :aria-hidden="variant === 'semi' ? undefined : 'true'"
        data-part="label"
      >
        <LpRollingText v-if="label" :value="label" />
      </span>
      <span :class="[ui.max, FADE, rangeShown ? '' : 'opacity-0']" aria-hidden="true" data-part="max">{{ formatter(max) }}</span>
    </div>
    </LpCollapse>
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </div>
</template>
