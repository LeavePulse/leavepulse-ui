<script setup lang="ts">
/*
 * The cover's own colours drifting slowly behind the full view (inside LpNowPlaying).
 *
 * The moving picture is LpShaderBackdrop's, which stops by itself off screen,
 * in a hidden window and with reduced motion; here it also stops with the
 * music. The cover is read once, at 16 pixels. One that may not be read
 * (another site without CORS) or is missing leaves the theme's colours.
 */
import { onBeforeUnmount, ref, shallowRef, watch } from "vue"
import { coverColors, type CoverColors } from "../composables/coverColors"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import LpShaderBackdrop from "./LpShaderBackdrop.vue"
import { FADE } from "./videoMotion"

const props = defineProps<{ player: AudioPlayer }>()

/** Leaned towards the surface, so the text over it keeps its contrast in a light theme and in a dark one. */
const calm = (color: string) => `color-mix(in oklab, ${color} 75%, var(--color-surface))`

const root = ref<HTMLElement | null>(null)
const colors = shallowRef<CoverColors | null>(null)
let latest = 0
watch(
  [() => props.player.track.value?.cover, root],
  async ([cover, el]) => {
    const mine = ++latest
    const found = cover && el ? await coverColors(cover, el.ownerDocument) : null
    if (mine === latest) colors.value = found
  },
  { immediate: true, flush: "post" },
)
onBeforeUnmount(() => void latest++)
</script>

<template>
  <div ref="root" class="pointer-events-none absolute inset-0 -z-1 overflow-hidden rounded-[inherit]" aria-hidden="true" data-part="backdrop">
    <Transition v-bind="FADE">
      <div :key="colors?.join() ?? ''" class="absolute inset-0" :style="colors ? { '--color-brand': calm(colors[0]), '--color-accent': calm(colors[1]), '--color-action': calm(colors[2]) } : undefined">
        <LpShaderBackdrop preset="aurora" :intensity="0.35" :speed="0.6" :fps="24" :paused="player.status.value !== 'playing'" />
      </div>
    </Transition>
  </div>
</template>
