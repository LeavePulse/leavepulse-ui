<script setup lang="ts">
/*
 * Three bars that rise and fall while a track plays and rest low while it is
 * paused: the mark of the current row. They say "sound is on", not what the
 * sound is; only transforms move, on the compositor, so a list left open for
 * an evening costs nothing. Still under reduced motion.
 */
defineProps<{ playing?: boolean }>()
</script>

<template>
  <span class="lp-playing-bars inline-flex h-3.5 items-end gap-0.5" :data-playing="playing || undefined" aria-hidden="true"><i /><i /><i /></span>
</template>

<style>
.lp-playing-bars > i {
  width: 3px;
  height: 100%;
  border-radius: 1px;
  background: currentColor;
  transform: scaleY(0.25);
  transform-origin: bottom;
  transition: transform var(--duration-medium) var(--ease-emphasized);
}
.lp-playing-bars[data-playing] > i {
  animation: lp-playing-bar 0.9s ease-in-out infinite alternate;
}
.lp-playing-bars > i:nth-child(2) {
  animation-duration: 0.7s !important;
  animation-delay: -0.4s !important;
}
.lp-playing-bars > i:nth-child(3) {
  animation-duration: 1.1s !important;
  animation-delay: -0.75s !important;
}
@keyframes lp-playing-bar {
  from {
    transform: scaleY(0.25);
  }
  to {
    transform: scaleY(1);
  }
}
@media (prefers-reduced-motion: reduce) {
  .lp-playing-bars[data-playing] > i {
    animation: none;
    transform: scaleY(0.7);
  }
}
</style>
