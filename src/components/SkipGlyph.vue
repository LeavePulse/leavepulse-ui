<script setup lang="ts">
/*
 * A skip back or forward by a number of seconds: a circling arrow with the
 * number inside it, so the button says how far it goes before it is pressed
 * (the double chevrons of rewind read as "faster", which these are not).
 */
import LpIcon from "./LpIcon.vue"

withDefaults(
  defineProps<{
    /** Seconds the skip moves. */
    seconds: number
    /** Back (counter-clockwise) or forward. */
    direction?: "back" | "forward"
    /** Size in px. */
    size?: number
  }>(),
  { direction: "back", size: 20 },
)
</script>

<template>
  <span class="relative inline-grid shrink-0 place-items-center" :style="{ width: `${size}px`, height: `${size}px` }" aria-hidden="true">
    <LpIcon :name="direction === 'back' ? 'lucide:rotate-ccw' : 'lucide:rotate-cw'" :size="size" class="col-start-1 row-start-1" />
    <span
      class="col-start-1 row-start-1 translate-y-[6%] font-sans leading-none font-bold tabular-nums"
      :style="{ fontSize: `${Math.round(size * (seconds >= 10 ? 0.36 : 0.42))}px` }"
    >{{ seconds }}</span>
  </span>
</template>
