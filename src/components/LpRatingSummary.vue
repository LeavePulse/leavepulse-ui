<script lang="ts">
// The consumer's class merges with the root's own.
export default { inheritAttrs: false }

/** The summary's parts, for its `ui` prop, `lpConfig({ ui: { ratingSummary } })` and `[data-part]` CSS. */
export type RatingSummaryPart = "root" | "score" | "average" | "stars" | "total" | "bars" | "bar" | "track" | "fill" | "count"

/** Wording of the rating summary. `{n}` is a number. */
export interface RatingSummaryLabels extends Record<string, string> {
  /** Under the stars: how many ratings the average is of. */
  total: string
  /** A bar's name for assistive tech: "{n} stars". */
  stars: string
  /** The whole block's name: "Average {avg} of {max}". */
  average: string
}

export const RATING_SUMMARY_LABELS: RatingSummaryLabels = {
  total: "{n} ratings",
  stars: "{n} stars",
  average: "Average {avg} of {max}",
}
</script>

<script setup lang="ts">
/*
 * Ratings at a glance: the average large, the stars under it, how many
 * ratings it is of, and a bar for each score from the top down, so a 4.2
 * made of fives and ones reads differently from a 4.2 made of fours.
 *
 *   <LpRatingSummary :counts="{ 5: 41, 4: 12, 3: 4, 2: 1, 1: 3 }" :delta="0.2" />
 *
 * The average is worked out from `counts` unless `average` is given (a
 * weighted or rounded one from the server). `delta` is the change against the
 * previous period, shown beside the average. With a `select` listener the bars
 * are buttons: a press filters the reviews to that score.
 */
import { computed, getCurrentInstance } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { formatNumber } from "./format"
import LpDelta from "./LpDelta.vue"
import LpRollingText from "./LpRollingText.vue"
import LpRating from "./LpRating.vue"
import { ratingAverage, ratingBars } from "./ratingSummary"

const props = withDefaults(
  defineProps<{
    /** How many ratings each score got, by score: `{ 5: 41, 4: 12, … }`, or an array from the top score down. */
    counts: Record<number, number> | number[]
    /** The highest score. */
    max?: number
    /** The average as the server has it; worked out from `counts` when unset. */
    average?: number
    /** Change against the previous period (a number is signed). */
    delta?: number | string
    /** The score marked as picked (the reviews are filtered to it). */
    selected?: number | null
    labels?: Partial<RatingSummaryLabels>
    /** Classes for the parts: root, score (the left block), average, stars, total, bars, bar, track, fill, count. */
    ui?: UiOverrides<RatingSummaryPart>
  }>(),
  { max: 5, selected: null },
)

const emit = defineEmits<{
  /** A score's bar was pressed (only with a listener: then the bars are buttons). */
  (e: "select", score: number): void
}>()

const text = useLabels<RatingSummaryLabels>("ratingSummary", RATING_SUMMARY_LABELS, () => props.labels)
const locale = useLocale()
const instance = getCurrentInstance()
const pressable = computed(() => !!instance?.vnode.props?.onSelect)

const bars = computed(() => ratingBars(props.counts, props.max))
const total = computed(() => bars.value.reduce((sum, b) => sum + b.count, 0))
const avg = computed(() => props.average ?? ratingAverage(bars.value))
const avgText = computed(() => formatNumber(avg.value, locale.value, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))

const ui = useUi<RatingSummaryPart>(
  "ratingSummary",
  () => ({
    root: "flex flex-wrap items-center gap-x-8 gap-y-4",
    score: "flex shrink-0 flex-col items-start gap-1.5",
    average: "flex items-baseline gap-2 text-page font-bold tabular-nums tracking-tight text-ink",
    stars: "",
    total: "text-xs text-muted",
    bars: "flex min-w-48 flex-1 flex-col gap-1.5",
    bar: "group/bar grid grid-cols-[1.25rem_1fr_2.5rem] items-center gap-2 rounded-small text-xs text-muted outline-none transition-colors duration-(--duration-medium) ease-[var(--ease-settle)] focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
    track: "relative h-2 overflow-hidden rounded-pill bg-surface-inset",
    fill: "absolute inset-y-0 left-0 rounded-pill bg-accent transition-[width,opacity] duration-(--duration-slow) ease-[var(--ease-travel)] motion-reduce:transition-none",
    count: "text-right tabular-nums",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
const pct = (count: number) => (total.value ? `${(count / total.value) * 100}%` : "0%")
</script>

<template>
  <div
    v-bind="rest"
    :class="rootClass"
    role="group"
    :aria-label="text.average.replace('{avg}', avgText).replace('{max}', String(max))"
    data-lp-rating-summary
    data-part="root"
  >
    <div :class="ui.score" data-part="score">
      <div :class="ui.average" data-part="average">
        <LpRollingText :value="avgText" />
        <LpDelta v-if="delta != null" :value="delta" class="text-sm font-medium" />
      </div>
      <LpRating :model-value="Math.round(avg * 2) / 2" :max="max" half readonly size="sm" tone="warning" :class="ui.stars" data-part="stars" />
      <span :class="ui.total" data-part="total">{{ text.total.replace("{n}", formatNumber(total, locale, { useGrouping: true })) }}</span>
    </div>
    <div :class="ui.bars" data-part="bars">
      <component
        :is="pressable ? 'button' : 'div'"
        v-for="b in bars"
        :key="b.score"
        :type="pressable ? 'button' : undefined"
        :class="[ui.bar, pressable ? 'cursor-pointer hover:text-ink' : '', selected === b.score ? 'text-ink' : '']"
        :aria-label="`${text.stars.replace('{n}', String(b.score))}: ${b.count}`"
        :aria-pressed="pressable ? selected === b.score : undefined"
        :data-score="b.score"
        data-part="bar"
        @click="pressable && emit('select', b.score)"
      >
        <span class="text-right tabular-nums">{{ b.score }}</span>
        <span :class="ui.track" data-part="track">
          <span :class="[ui.fill, selected != null && selected !== b.score ? 'opacity-40' : '']" :style="{ width: pct(b.count) }" data-part="fill" />
        </span>
        <span :class="ui.count" data-part="count">{{ formatNumber(b.count, locale, { useGrouping: true }) }}</span>
      </component>
    </div>
  </div>
</template>
