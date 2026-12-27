<script setup lang="ts">
/*
 * Play and pause as one solid glyph that turns from one into the other: the
 * triangle splits down its middle and each half reshapes into a bar. Drawn
 * as a single clip-path polygon with the same ten points in both shapes, so
 * every browser eases between them (a path's `d` does not animate in
 * WebKit). The two halves are one polygon joined by a bridge of no width
 * along the top: two separate shapes edge to edge left a hairline seam down
 * the triangle, and overlapped they doubled a translucent colour there.
 * Solid, not outlined: a transport's main button reads at a glance among the
 * line icons beside it. The triangle sits a little right of the box's
 * middle, where its weight looks centred.
 */
withDefaults(
  defineProps<{
    /** Shows pause (the thing is playing); play otherwise. */
    playing?: boolean
    /** Size in px; 0 leaves it to a class. */
    size?: number
  }>(),
  { playing: false, size: 16 },
)
</script>

<template>
  <span
    class="lp-play-glyph inline-block shrink-0"
    :data-playing="playing || undefined"
    :style="size ? { width: `${size}px`, height: `${size}px` } : undefined"
    aria-hidden="true"
  />
</template>

<style>
/* Unscoped: the glyph is placed inside other components' buttons and transitions. */
.lp-play-glyph {
  background: currentColor;
  /* Play: left half (5 points, back to its start), then right half (5 points). */
  clip-path: polygon(24% 8%, 59% 29%, 59% 71%, 24% 92%, 24% 8%, 59% 29%, 94% 50%, 94% 50%, 59% 71%, 59% 29%);
  transition: clip-path var(--duration-medium) var(--ease-emphasized);
}
.lp-play-glyph[data-playing] {
  /* Pause: left bar, then right bar, joined along the top edge. */
  clip-path: polygon(18% 10%, 41% 10%, 41% 90%, 18% 90%, 18% 10%, 59% 10%, 82% 10%, 82% 90%, 59% 90%, 59% 10%);
}
@media (prefers-reduced-motion: reduce) {
  .lp-play-glyph {
    transition: none;
  }
}
</style>
