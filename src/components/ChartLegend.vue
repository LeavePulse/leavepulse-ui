<script setup lang="ts">
/*
 * LpChart's legend: one button per series, which also hides and shows it.
 * A series on the right axis carries a mark saying so.
 */
import LegendSwatch from "./LegendSwatch.vue"
import { mergeClass } from "../composables/useMergedClass"

defineProps<{
  series: readonly { id: string; name: string; color: string; axis: "left" | "right" }[]
  hidden: ReadonlySet<string>
  /** Mark the series measured on the right axis. */
  rightAxis: boolean
  rightAxisLabel: string
  /** The chart's part classes (its `ui`), merged over the legend's own. */
  ui?: Partial<Record<"legend" | "legendItem" | "legendLabel", string>>
}>()

const emit = defineEmits<{ (e: "toggle", id: string): void }>()
</script>

<template>
  <div :class="mergeClass('flex flex-wrap items-center gap-x-4 gap-y-1.5', ui?.legend)" data-part="legend">
    <button
      v-for="s in series"
      :key="s.id"
      type="button"
      :class="[mergeClass('group flex cursor-pointer items-center gap-1.5 rounded-inner text-xs outline-none transition-opacity duration-fast focus-visible:ring-2 focus-visible:ring-ring', ui?.legendItem), hidden.has(s.id) ? 'opacity-40' : '']"
      data-part="legendItem"
      :aria-pressed="!hidden.has(s.id)"
      @click="emit('toggle', s.id)"
    >
      <LegendSwatch :color="s.color" />
      <span :class="mergeClass('text-muted-strong group-hover:text-ink', ui?.legendLabel)" data-part="legendLabel">{{ s.name }}</span>
      <span
        v-if="rightAxis && s.axis === 'right'"
        class="text-[10px] text-muted"
        :title="rightAxisLabel"
      >
        ↗
      </span>
    </button>
  </div>
</template>
