<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** One band of an LpCategoryBar: from the previous band's end up to `to`. */
export interface CategoryBand {
  to: number
  /** A tone name (danger, warning, success, brand, neutral) or any CSS colour. */
  tone: string
  label?: string
}
</script>

<script setup lang="ts">
/*
 * A straight bar cut into bands, with a marker at the current value: TPS
 * against red / amber / green, RAM headroom, ping bands. Reads in a table cell
 * or a KPI card where a dial would be too big.
 *
 *   <LpCategoryBar :value="17.4" :min="0" :bands="[{ to: 12, tone: 'danger' }, { to: 18, tone: 'warning' }, { to: 20, tone: 'success' }]" />
 *
 * - `bands` run from `min` up, each to its `to`; the last one's end is the max.
 * - A meter to a screen reader (`label`, value, and the band it is in).
 * - `showLabels` prints the band edges under the bar.
 */
import { computed } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { toneColor } from "./tone"
import { formatNumber } from "./format"
import { useLocale } from "../composables/useLocale"

const props = withDefaults(
  defineProps<{
    value?: number
    bands: CategoryBand[]
    min?: number
    label?: string
    showLabels?: boolean
    format?: (value: number) => string
  }>(),
  { min: 0, showLabels: false },
)

const max = computed(() => props.bands[props.bands.length - 1]?.to ?? props.min + 1)
const span = computed(() => max.value - props.min || 1)
const colorOf = (tone: string) => toneColor(tone)
const segments = computed(() => {
  let from = props.min
  return props.bands.map((b) => {
    const seg = { ...b, from, width: ((b.to - from) / span.value) * 100, color: colorOf(b.tone) }
    from = b.to
    return seg
  })
})
const clamped = computed(() => (props.value == null ? null : Math.min(max.value, Math.max(props.min, props.value))))
const at = computed(() => (clamped.value == null ? null : ((clamped.value - props.min) / span.value) * 100))
const band = computed(() => (props.value == null ? undefined : segments.value.find((s) => props.value! <= s.to) ?? segments.value[segments.value.length - 1]))
const locale = useLocale()
const fmt = (v: number) => (props.format ? props.format(v) : formatNumber(v, locale.value))

const { class: rootClass, attrs: rest } = useMergedAttrs(() => "flex w-full flex-col gap-1")
</script>

<template>
  <div
    v-bind="rest"
    :class="rootClass"
    role="meter"
    :aria-label="label"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :aria-valuenow="value"
    :aria-valuetext="value == null ? undefined : `${fmt(value)}${band?.label ? `, ${band.label}` : ''}`"
    data-lp-category-bar
  >
    <div class="relative h-2">
      <div class="flex h-full gap-0.5 overflow-hidden rounded-pill">
        <span v-for="(s, i) in segments" :key="i" class="h-full" :style="{ width: `${s.width}%`, background: s.color, opacity: band === s || value == null ? 1 : 0.35 }" />
      </div>
      <span
        v-if="at != null"
        class="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface shadow transition-[inset-inline-start] duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none rtl:translate-x-1/2"
        :style="{ insetInlineStart: `${at}%`, background: band?.color }"
        aria-hidden="true"
        data-part="marker"
      />
    </div>
    <div v-if="showLabels" class="relative h-4 text-[10px] tabular-nums text-muted" aria-hidden="true">
      <span class="absolute start-0">{{ fmt(min) }}</span>
      <span v-for="(s, i) in segments" :key="i" class="absolute -translate-x-1/2" :style="{ insetInlineStart: `${((s.to - min) / (max - min || 1)) * 100}%` }" :class="i === segments.length - 1 ? '!translate-x-[-100%] rtl:!translate-x-0' : 'rtl:translate-x-1/2'">{{ fmt(s.to) }}</span>
    </div>
  </div>
</template>
