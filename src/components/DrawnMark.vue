<script setup lang="ts">
/*
 * A tick (or a dash) that draws itself in with its pen, rather than popping
 * into place: shared by LpCheckbox and LpCopyButton, so a box ticked and a
 * value copied answer with the same stroke.
 *
 * Both marks are always drawn into the same 24-unit box; `mark` says which one
 * is showing. The other one is rubbed out the way it came, so a mixed box
 * becoming ticked turns its dash into the tick instead of swapping glyphs.
 * Each path is measured as 1 (pathLength) and moved by its dash offset.
 *
 * The host times it with custom properties on any ancestor:
 * `--draw-delay` (wait before drawing in, default 0s) and `--draw-duration`
 * (default the medium motion token). Rubbing out is always fast and
 * immediate. Under reduced motion the mark is simply there or not.
 */
withDefaults(defineProps<{
  /** Which mark is showing; null for none. */
  mark?: "check" | "dash" | null
  /** Stroke width in the 24-unit box (lucide's own is 2). */
  stroke?: number
}>(), { mark: null, stroke: 2 })
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="stroke"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="lp-drawn-mark"
  >
    <path d="M20 6 9 17l-5-5" pathLength="1" :data-on="mark === 'check' || undefined" />
    <path d="M5 12h14" pathLength="1" :data-on="mark === 'dash' || undefined" />
  </svg>
</template>

<style scoped>
.lp-drawn-mark path {
  stroke-dasharray: 1 2;
  stroke-dashoffset: 1;
  transition: stroke-dashoffset var(--duration-fast) var(--ease-emphasized);
}

.lp-drawn-mark path[data-on] {
  stroke-dashoffset: 0;
  transition: stroke-dashoffset var(--draw-duration, var(--duration-medium)) var(--ease-emphasized) var(--draw-delay, 0s);
}

@media (prefers-reduced-motion: reduce) {
  .lp-drawn-mark path,
  .lp-drawn-mark path[data-on] {
    transition: none;
  }
}
</style>
