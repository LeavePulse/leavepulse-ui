<script lang="ts">
/** The rail's own classes, for a slider's part table to start from. */
export const RAIL_TRACK = "relative h-1.5 grow overflow-hidden rounded-pill bg-surface-soft"
export const RAIL_FILL = "absolute h-full rounded-pill bg-brand"
</script>

<script setup lang="ts">
/* The track of a slider and the filled part of it, one thumb or two. */
import { SliderRange, SliderTrack } from "reka-ui"

defineProps<{
  /** Replaces the track's classes (a slider's `ui.track`); unset, the rail's own. */
  trackClass?: string
  /** Replaces the fill's classes (a slider's `ui.fill`); unset, the rail's own. */
  fillClass?: string
  /** Where the fill ends while it is on its way there. */
  fillStyle?: Record<string, string>
}>()
</script>

<template>
  <SliderTrack :class="trackClass ?? RAIL_TRACK" data-part="track">
    <SliderRange :class="fillClass ?? RAIL_FILL" :style="fillStyle" data-part="fill" />
  </SliderTrack>
</template>
