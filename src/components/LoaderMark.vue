<script setup lang="ts">
/*
 * The drawing inside LpLoader: one of the four indicators plus its text.
 * Internal — it exists so LpLoader can show the same mark on its own and as a
 * placeholder swapped with content without writing it out twice. Its root
 * takes the class and attributes LpLoader merged for it.
 */
import type { LoaderPart, LoaderSize, LoaderVariant } from "./LpLoader.vue"

defineProps<{
  variant: LoaderVariant
  size: LoaderSize
  track: boolean
  label?: string
  /** What a screen reader hears when there is no visible label. */
  spoken: string
  /** LpLoader's resolved part classes (root goes through the class attribute). */
  ui: Record<LoaderPart, string>
}>()

const SPINNER = { inline: "size-[1em]", sm: "size-3.5", md: "size-5", lg: "size-8" }
const DOT = { inline: "size-[0.25em]", sm: "size-1.5", md: "size-2", lg: "size-2.5" }
const BAR = { inline: "h-[0.2em]", sm: "h-0.5", md: "h-[3px]", lg: "h-1" }
const CELL = { inline: "size-[0.3em]", sm: "size-1", md: "size-1.5", lg: "size-2" }
const CELL_GAP = { inline: "gap-[0.08em]", sm: "gap-px", md: "gap-0.5", lg: "gap-[3px]" }
</script>

<template>
  <span role="status" data-lp-loader data-lp-progress data-part="root">
    <template v-if="variant === 'bar'">
      <span v-if="label" :class="ui.label" data-part="label">{{ label }}</span>
      <span :class="[ui.track, BAR[size]]" aria-hidden="true" data-part="track">
        <span :class="ui.fill" data-part="fill" />
      </span>
    </template>
    <template v-else>
      <svg v-if="variant === 'spinner'" viewBox="0 0 24 24" fill="none" :class="[ui.indicator, SPINNER[size]]" aria-hidden="true" data-part="indicator">
        <circle v-if="track" cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" opacity="0.2" />
        <path d="M21 12a9 9 0 1 1-6.219-8.56" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </svg>
      <span v-else-if="variant === 'grid'" :class="[ui.indicator, CELL_GAP[size]]" aria-hidden="true" data-part="indicator">
        <span
          v-for="i in 9"
          :key="i"
          :class="[ui.cell, CELL[size]]"
          data-part="cell"
          :style="{ animationDelay: `${(((i - 1) % 3) + Math.floor((i - 1) / 3)) * 110}ms` }"
        />
      </span>
      <span v-else :class="ui.indicator" aria-hidden="true" data-part="indicator">
        <span
          v-for="i in 3"
          :key="i"
          :class="[ui.dot, DOT[size]]"
          data-part="dot"
          :style="{ animationDelay: `${(i - 1) * 160}ms` }"
        />
      </span>
      <span v-if="label" :class="ui.label" data-part="label">{{ label }}</span>
    </template>
    <span v-if="!label" class="sr-only">{{ spoken }}</span>
  </span>
</template>

<style>
/*
 * Unscoped, namespaced under lp-loader: the keyframes are named in the
 * elements' own `animation`, which a scoped stylesheet would rename.
 */
.lp-loader-spin {
  animation: lp-loader-spin 0.8s linear infinite;
}
@keyframes lp-loader-spin {
  to { transform: rotate(360deg); }
}

/* Each dot swells and brightens in turn: a wave that reads as "still going". */
.lp-loader-dot {
  animation: lp-loader-dot 0.96s var(--ease-emphasized, ease-in-out) infinite both;
}
@keyframes lp-loader-dot {
  0%, 80%, 100% { transform: scale(0.6); opacity: 0.35; }
  40% { transform: scale(1); opacity: 1; }
}

/* The grid lights its cells along the diagonal, corner to corner, the
   pixel-styled loader: each cell dims and brightens a beat after the one
   before it, so the wave reads as a direction rather than a flicker. */
.lp-loader-cell {
  animation: lp-loader-cell 1.1s ease-in-out infinite both;
}
@keyframes lp-loader-cell {
  0%, 70%, 100% { opacity: 0.2; }
  35% { opacity: 1; }
}

/* The bar's run is the kit's sweep (.lp-sweep in tokens.css), the same one
   LpActivityLine draws: it enters past one edge and leaves past the other,
   so the bar never sits still and never looks full. */

@media (prefers-reduced-motion: reduce) {
  .lp-loader-spin,
  .lp-loader-dot,
  .lp-loader-cell,
  .lp-loader-bar {
    animation: lp-loader-breathe 1.6s ease-in-out infinite;
    transform: none;
  }
  .lp-loader-dot,
  .lp-loader-cell { opacity: 1; }
  @keyframes lp-loader-breathe {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.4; }
  }
}
</style>
