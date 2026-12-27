<script setup lang="ts">
/* A podcast: a wide cover, steps of 15 seconds, the speed, chapters, and the app's own Share. */
import { LpButton, LpIcon, LpNowPlaying, type AudioPlayer } from "../../../src"

defineProps<{ player: AudioPlayer }>()
const emit = defineEmits<{ share: [id: string] }>()
</script>

<template>
  <LpNowPlaying
    :player="player"
    view="chapters"
    playing-from="The Night Desk"
    :controls="['rate', 'back', 'play', 'forward', 'share']"
    :tools="['volume', 'chapters', 'queue']"
    :ui="{ cover: 'w-full aspect-video max-h-full rounded-panel' }"
  >
    <template #share="{ track }">
      <LpButton variant="muted" square class="size-12 rounded-pill" aria-label="Share" @click="track && emit('share', track.id)"><LpIcon name="lucide:share-2" :size="20" /></LpButton>
    </template>
  </LpNowPlaying>
</template>
