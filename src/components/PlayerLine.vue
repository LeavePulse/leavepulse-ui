<script setup lang="ts">
/* How far the track is, as a line to look at (the mini player's top edge). Not an LpPlayerSeek: what an app does to its seek bars is not meant for this. */
import { ref } from "vue"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { nodeWindow } from "../composables/realm"
import { usePlayerClock } from "../composables/usePlayerClock"
import { useGlide } from "./strip"

const props = defineProps<{ player: AudioPlayer; fillClass: string }>()

const el = ref<HTMLElement | null>(null)
const width = () => el.value?.clientWidth ?? 0
const { now } = usePlayerClock(props.player, width)
const total = props.player.duration
const share = useGlide(() => (total.value ? Math.min(1, now.value / total.value) : 0), {
  width,
  pace: () => (total.value ? props.player.rate.value / total.value : 0),
  direct: () => false,
  view: () => (el.value ? nodeWindow(el.value) : undefined),
})
</script>

<template>
  <div ref="el">
    <div :class="fillClass" :style="{ width: `${share * 100}%` }" data-part="progressFill" />
  </div>
</template>
