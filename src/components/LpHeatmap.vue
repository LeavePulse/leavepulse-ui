<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpHeatmap. */
export type HeatmapLabels = { less: string; more: string }
</script>

<script setup lang="ts">
/*
 * Values on a grid, as shades: players online by hour × weekday, incidents a
 * day, requests per node per hour. Where the busy hours are reads at a glance.
 *
 *   <LpHeatmap :rows="['Mon', …]" :columns="hours" :values="matrix" :format="(v) => `${v} players`" />
 *
 * - `values[row][column]`; `null` is no data (an empty cell). Shades run from
 *   the surface to `tone` between `min` and `max` (the data's own range unless
 *   given), in `steps` levels with a legend under the grid.
 * - A table to a screen reader, each cell named "row, column: value"; the
 *   tooltip on hover says the same.
 * - The cells fade in column by column when it comes into view, and change
 *   shade smoothly when the values do.
 */
import { computed } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useReveal } from "../composables/useReveal"
import { toneLook } from "./tone"
import { formatNumber } from "./format"
import { useLocale } from "../composables/useLocale"

const props = withDefaults(
  defineProps<{
    rows: string[]
    columns: string[]
    values: (number | null)[][]
    min?: number
    max?: number
    tone?: string
    steps?: number
    format?: (value: number) => string
    /** Show every n-th column label (for 24 hours, 3 or 6). */
    columnLabelEvery?: number
    caption?: string
    labels?: Partial<HeatmapLabels>
  }>(),
  { tone: "brand", steps: 5, columnLabelEvery: 1 },
)
const labels = useLabels<HeatmapLabels>("heatmap", { less: "Less", more: "More" }, () => props.labels)

const flat = computed(() => props.values.flat().filter((v): v is number => v != null))
// The data's own range (900–1000 has contrast too); 0 only when there is no data.
const lo = computed(() => props.min ?? (flat.value.length ? Math.min(...flat.value) : 0))
const hi = computed(() => props.max ?? Math.max(...flat.value, lo.value + 1))
const level = (v: number | null) => (v == null ? -1 : Math.min(props.steps - 1, Math.floor(((v - lo.value) / (hi.value - lo.value || 1)) * props.steps)))
const color = computed(() => toneLook(props.tone).color)
const shade = (l: number) => (l < 0 ? "transparent" : `color-mix(in oklab, ${color.value} ${Math.round(12 + (l / Math.max(1, props.steps - 1)) * 88)}%, var(--color-surface-soft))`)
const locale = useLocale()
const fmt = (v: number | null) => (v == null ? "—" : props.format ? props.format(v) : formatNumber(v, locale.value))

const { el, revealed } = useReveal({ threshold: 0.2 })
const { class: rootClass, attrs: rest } = useMergedAttrs(() => "inline-flex max-w-full flex-col gap-2 overflow-x-auto")
</script>

<template>
  <div ref="el" v-bind="rest" :class="rootClass" data-lp-heatmap>
    <table class="border-separate border-spacing-[3px] text-[10px] text-muted">
      <caption v-if="caption" class="sr-only">{{ caption }}</caption>
      <thead>
        <tr>
          <td />
          <th v-for="(c, j) in columns" :key="j" scope="col" class="font-normal">
            <span :class="j % columnLabelEvery === 0 ? '' : 'sr-only'">{{ c }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(r, i) in rows" :key="i">
          <th scope="row" class="pe-1 text-end font-normal">{{ r }}</th>
          <td
            v-for="(c, j) in columns"
            :key="j"
            class="size-4 min-w-4 rounded-[3px] p-0 transition-[background-color,opacity,scale] duration-[var(--duration-slow)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
            :class="values[i]?.[j] == null ? 'outline outline-1 -outline-offset-1 outline-line' : ''"
            :style="{ background: shade(level(values[i]?.[j] ?? null)), opacity: revealed ? 1 : 0, scale: revealed ? '1' : '0.6', transitionDelay: revealed ? `${j * 18}ms` : '0ms' }"
            :title="`${r}, ${c}: ${fmt(values[i]?.[j] ?? null)}`"
            :data-level="level(values[i]?.[j] ?? null)"
          >
            <span class="sr-only">{{ fmt(values[i]?.[j] ?? null) }}</span>
          </td>
        </tr>
      </tbody>
    </table>
    <div class="flex items-center justify-end gap-1 text-[10px] text-muted" aria-hidden="true">
      {{ labels.less }}
      <span v-for="l in steps" :key="l" class="size-3 rounded-[3px]" :style="{ background: shade(l - 1) }" />
      {{ labels.more }}
    </div>
  </div>
</template>
