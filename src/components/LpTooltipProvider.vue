<script setup lang="ts">
/* lp-ui: none — renders no element of its own, only shares timing with the tooltips below it */
/*
 * Shared timing for every LpTooltip below it: once one tip is showing, moving
 * to the next opens it without waiting the delay again. Mount once near the
 * app root; tooltips outside any provider keep working on their own.
 *
 * It is also a travel group (`travel`, on by default): after the first tip
 * has opened, moving to a neighbour — by pointer within `skipDelay` of the
 * last one closing, or by keyboard focus — does not close one tip and open
 * another, it MOVES the open tip to the new trigger on a spring. Tips in a
 * group grow out of their trigger and drain back into it as they close.
 * LpHoverCards below it travel the same way among themselves (a row of faces
 * keeps one card that switches person), and after the first card the next
 * opens without its delay. Under reduced motion the swap is instant.
 */
import { TooltipProvider } from "reka-ui"
import { provideTravelGroup } from "../composables/useTravelGroup"

const props = withDefaults(
  defineProps<{
    /** Milliseconds before the first tip appears on hover. */
    delay?: number
    /** How long after a tip closes the next one still opens at once (and travels from it). */
    skipDelay?: number
    /** Move an open tip or card to the neighbour instead of closing and reopening; grow tips out of their trigger. */
    travel?: boolean
  }>(),
  { delay: 200, skipDelay: 300, travel: true },
)

provideTravelGroup({ window: () => props.skipDelay, enabled: () => props.travel })
</script>

<template>
  <TooltipProvider :delay-duration="delay" :skip-delay-duration="skipDelay">
    <slot />
  </TooltipProvider>
</template>
