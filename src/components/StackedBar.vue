<script setup lang="ts">
/*
 * One bar made of parts, and the legend naming them: what LpQuota stacks
 * (storage by kind) and LpShareBar shows (where the time went). One drawing
 * for both, so they look and move alike.
 *
 * - `segments` come from quotaSegments(): label, value, colour, share of the
 *   bar. `limitAt` draws the limit's mark once the bar runs past it.
 * - Hovering a part (on the bar or in the legend) lights it and dims the rest.
 */
import { ref } from "vue"
import { METER_TRACK } from "./meter"
import type { QuotaSegment } from "./quota"

const props = withDefaults(
  defineProps<{
    segments: readonly QuotaSegment[]
    /** The bar has been seen: parts grow from empty once. */
    revealed?: boolean
    limitAt?: number | null
    /** Draw the bar (off: the legend alone, placed apart from its bar). */
    bar?: boolean
    legend?: boolean
    /** How a value is written in the legend. */
    format: (value: number) => string
    /** Each part's share of the whole beside its value ("42%"). */
    percent?: (share: number) => string
    /** A taller bar (a share bar is the point of its row). */
    tall?: boolean
  }>(),
  { revealed: true, limitAt: null, bar: true, legend: true, percent: undefined, tall: false },
)
const lit = ref<number | null>(null)
const dim = (i: number) => (lit.value !== null && lit.value !== i ? "opacity-35" : "")
</script>

<template>
  <div v-if="bar" class="relative" :class="[METER_TRACK, tall ? 'h-2.5' : '']" aria-hidden="true" data-part="bar">
    <div class="flex h-full w-full gap-px overflow-hidden rounded-pill" @pointerleave="lit = null">
      <span
        v-for="(seg, i) in segments"
        :key="seg.label"
        class="h-full shrink-0 transition-[width,background-color,opacity] duration-700 ease-(--ease-emphasized) motion-reduce:transition-none"
        :class="dim(i)"
        :style="{ width: revealed ? `${seg.share * 100}%` : '0%', backgroundColor: seg.color }"
        data-part="segment"
        @pointerenter="lit = i"
      />
    </div>
    <!-- The limit, once the bar has run past it. Taller than the track so it
         reads as a line across the bar, not as one more part. -->
    <span
      class="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-pill bg-ink transition-[left,opacity] duration-700 ease-(--ease-emphasized) motion-reduce:transition-none"
      :style="{ left: `${(limitAt ?? 1) * 100}%`, opacity: limitAt != null && revealed ? 1 : 0 }"
    />
  </div>
  <ul v-if="legend" :class="bar ? 'mt-2' : ''" class="flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-muted" data-part="legend" @pointerleave="lit = null">
    <li
      v-for="(seg, i) in segments"
      :key="seg.label"
      class="flex items-center gap-1.5 transition-opacity duration-[var(--duration-fast)]"
      :class="dim(i)"
      @pointerenter="lit = i"
    >
      <span class="size-2 shrink-0 rounded-full" :style="{ backgroundColor: seg.color }" aria-hidden="true" />
      <span>{{ seg.label }}</span>
      <span class="font-mono tabular-nums text-muted-strong">{{ format(seg.value) }}</span>
      <span v-if="percent" class="font-mono tabular-nums">{{ percent(seg.share) }}</span>
    </li>
  </ul>
</template>
