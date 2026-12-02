<script setup lang="ts">
/*
 * One bar made of parts, and the legend naming them: what LpQuota stacks
 * (storage by kind) and LpShareBar shows (where the time went). One drawing
 * for both, so they look and move alike.
 *
 * - `segments` come from quotaSegments(): label, value, colour, share of the
 *   bar. `limitAt` draws the limit's mark once the bar runs past it.
 * - Hovering a part (on the bar or in the legend) lights it and dims the rest.
 *   `v-model:lit` shares which one is lit with a drawing of the owner's own
 *   (LpContextMeter's dot field lights with the legend).
 * - `keys`: the legend is one Tab stop, ← → walk its chips, and the focused
 *   chip is lit as the hovered one is.
 */
import { computed } from "vue"
import { useRovingFocus } from "../composables/useRovingFocus"
import { mergeClass } from "../composables/useMergedClass"
import { METER_TRACK } from "./meter"
import LpCollapse from "./LpCollapse.vue"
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
    /** The legend takes the keyboard: one Tab stop, arrows walk the chips, focus lights one. */
    keys?: boolean
    /** The owner's part classes (its `ui`), merged over the bar's own: bar, segment, legend, chip, swatch. */
    ui?: Partial<Record<"bar" | "segment" | "legend" | "chip" | "swatch", string>>
  }>(),
  { revealed: true, limitAt: null, bar: true, legend: true, percent: undefined, tall: false, keys: false },
)
/** The part lit (hovered or focused), by index; shared through `v-model:lit`. */
const lit = defineModel<number | null>("lit", { default: null })
const dim = (i: number) => (lit.value !== null && lit.value !== i ? "opacity-35" : "")

const roving = useRovingFocus(
  () => props.segments.map((seg, i) => ({ id: String(i), label: seg.label })),
  { orientation: "both", typeahead: true },
)
const chipProps = (i: number) => (props.keys ? { ...roving.itemProps(String(i)), onFocus: () => { roving.focus(String(i)); lit.value = i } } : {})
const legendKeys = computed(() => (props.keys ? { ref: roving.containerProps.value.ref, onKeydown: roving.onKeydown } : {}))
function onLegendFocusOut(event: FocusEvent) {
  const to = event.relatedTarget as Node | null
  if (!to || !(event.currentTarget as Node).contains(to)) lit.value = null
}
</script>

<template>
  <div v-if="bar" class="relative" :class="mergeClass(METER_TRACK, tall ? 'h-2.5' : '', ui?.bar)" aria-hidden="true" data-part="bar">
    <div class="flex h-full w-full gap-px overflow-hidden rounded-pill" @pointerleave="lit = null">
      <span
        v-for="(seg, i) in segments"
        :key="seg.label"
        :class="[mergeClass('h-full shrink-0 transition-[width,background-color,opacity] ease-(--ease-emphasized) [transition-duration:700ms,700ms,var(--duration-medium)] motion-reduce:transition-none', ui?.segment), dim(i)]"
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
  <!-- The legend folds away and back when `legend` is switched; flow-root
       keeps its top margin inside the fold, so nothing jumps when it ends. -->
  <LpCollapse :open="legend" class="flow-root">
  <ul
    v-bind="legendKeys"
    :class="mergeClass('flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-muted', bar ? 'mt-2' : '', ui?.legend)"
    data-part="legend"
    @pointerleave="lit = null"
    @focusout="keys && onLegendFocusOut($event)"
  >
    <li
      v-for="(seg, i) in segments"
      :key="seg.label"
      v-bind="chipProps(i)"
      :class="[mergeClass('flex items-center gap-1.5 transition-opacity duration-[var(--duration-medium)]', keys && '-mx-1.5 rounded-pill px-1.5 py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring', ui?.chip), dim(i)]"
      data-part="chip"
      @pointerenter="lit = i"
    >
      <span :class="mergeClass('size-2 shrink-0 rounded-full', ui?.swatch)" :style="{ backgroundColor: seg.color }" aria-hidden="true" data-part="swatch" />
      <span>{{ seg.label }}</span>
      <span class="font-mono tabular-nums text-muted-strong">{{ format(seg.value) }}</span>
      <span v-if="percent" class="font-mono tabular-nums">{{ percent(seg.share) }}</span>
    </li>
  </ul>
  </LpCollapse>
</template>
