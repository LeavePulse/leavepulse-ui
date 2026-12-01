<script setup lang="ts">
/*
 * LpChart's hover card: the point's label and every visible series' reading.
 *
 * It trails the pointer on a soft spring rather than being pinned to it. Two
 * reasons it is animated rather than positioned directly: the crosshair SNAPS
 * to the nearest point, so a pinned card would jump a whole band at a time
 * sideways while gliding vertically; and a card that lags slightly reads as
 * following the cursor instead of being welded to it.
 *
 * It appears where it belongs and only glides once it is up: the first frame
 * is already at the target, so a hover never sees it fly in from the plot's
 * corner. Over bars it rides a firmer spring (`spring`) from column to column.
 */
import { Motion } from "motion-v"
import LpShift from "./LpShift.vue"
import { PANEL_SURFACE } from "./dropdown"
import { mergeClass } from "../composables/useMergedClass"
import { computed } from "vue"
import { usePillTransition } from "../composables/usePillTransition"
import { usePrefersReducedMotion } from "../composables/useReducedMotion"
import { springTransition, type SpringFeel } from "../composables/useSpring"

const props = defineProps<{
  label: string
  rows: readonly { id: string; name: string; color: string; text: string }[]
  /** Where the card points from; `flip` puts it on the left of that point. */
  target: { x: number; y: number; flip: boolean }
  /** A spring of its own (stiffness/damping, or a bounce); the trailing "float" feel without one. */
  spring?: SpringFeel
  /** The chart's part classes (its `ui`), merged over the card's own. */
  ui?: Partial<Record<"tooltip" | "tooltipLabel" | "tooltipRow" | "tooltipValue", string>>
}>()

const floatTransition = usePillTransition("float")
const reduced = usePrefersReducedMotion()
const transition = computed(() =>
  props.spring && !reduced.value ? springTransition(props.spring) : floatTransition.value,
)
const place = (t: { x: number; y: number; flip: boolean }) => ({
  x: t.flip ? `calc(${t.x}px - 100%)` : `${t.x}px`,
  y: `calc(${t.y}px - 50%)`,
})
// Read once, at mount: where the card first shows up.
const initial = { opacity: 0, scale: 0.96, ...place(props.target) }
</script>

<template>
  <Motion
    as="div"
    :class="mergeClass(`pointer-events-none absolute left-0 top-0 z-(--z-tooltip) min-w-32 px-2.5 py-2 group-data-[state=open]/plot:hidden ${PANEL_SURFACE}`, ui?.tooltip)"
    data-lp-chart-tooltip
    data-part="tooltip"
    :initial="initial"
    :animate="{ opacity: 1, scale: 1, ...place(target) }"
    :transition="transition"
  >
    <!-- A point where one series has no value drops a row; easing the box
         keeps the card from snapping mid-glide. -->
    <LpShift axis="both">
      <div :class="mergeClass('mb-1 text-[11px] font-medium text-muted-strong', ui?.tooltipLabel)" data-part="tooltipLabel">
        {{ label }}
      </div>
      <div class="flex flex-col gap-1">
        <div
          v-for="r in rows"
          :key="r.id"
          :class="mergeClass('flex items-center justify-between gap-3 text-xs', ui?.tooltipRow)"
          data-part="tooltipRow"
        >
          <span class="flex items-center gap-1.5 text-muted">
            <span class="size-1.5 shrink-0 rounded-full" :style="{ backgroundColor: r.color }" />
            {{ r.name }}
          </span>
          <span :class="mergeClass('font-mono tabular-nums text-ink', ui?.tooltipValue)" data-part="tooltipValue">{{ r.text }}</span>
        </div>
      </div>
    </LpShift>
  </Motion>
</template>
