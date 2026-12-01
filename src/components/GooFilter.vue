<script setup lang="ts">
/*
 * The "goo" filter, once for the kit: shapes that come near each other melt
 * into one, like drops of ink running together (OTP cells fusing into a
 * capsule, a blob following a drag, palette seams).
 *
 *   <GooFilter :id="gooId" />
 *   <div aria-hidden="true" :style="{ filter: `url(#${gooId})` }"> …blobs… </div>
 *   <div> …crisp text, NOT filtered… </div>
 *
 * How: the shapes are blurred, then their alpha is pushed through a steep
 * curve (alpha × 20 − 10), so the soft halo between two blobs that are close
 * enough tips back to solid and the edges come out sharp again. Colour
 * channels pass through untouched, so a blob keeps its fill.
 *
 * Apply it ONLY to a layer of plain silhouettes. Text under it is blurred and
 * thresholded into mush, so labels sit on a separate layer above.
 */
withDefaults(
  defineProps<{
    /** The filter's id; reference it as `filter: url(#id)`. Make it unique (useId). */
    id: string
    /** Blur radius in px before the threshold: how far apart two blobs can be and still join, 2..20. */
    blur?: number
  }>(),
  { blur: 8 },
)
</script>

<template>
  <svg aria-hidden="true" focusable="false" width="0" height="0" class="pointer-events-none absolute size-0 overflow-hidden">
    <defs>
      <filter :id="id" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">
        <feGaussianBlur in="SourceGraphic" :stdDeviation="blur" result="blur" />
        <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -10" />
      </filter>
    </defs>
  </svg>
</template>
