<script setup lang="ts">
/*
 * The cover's own colours in large pools, wandering slowly behind the full view (inside LpNowPlaying).
 *
 * The moving picture is LpShaderBackdrop's `bloom`, which stops by itself off
 * screen, in a hidden window and with reduced motion, holds the colours close
 * enough to the surface for text, and pours one song's colours into the
 * next's; here it also stops with the music. The cover is read once, at 16
 * pixels. One that may not be read (another site without CORS) or is missing
 * leaves the theme's colours.
 */
import { onBeforeUnmount, ref, shallowRef, watch } from "vue"
import { coverColors, type CoverColors } from "../composables/coverColors"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import LpShaderBackdrop from "./LpShaderBackdrop.vue"

const props = defineProps<{ player: AudioPlayer }>()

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
    <LpShaderBackdrop preset="bloom" :colors="colors ?? undefined" :intensity="0.75" :fps="24" :paused="player.status.value !== 'playing'" />
  </div>
</template>
