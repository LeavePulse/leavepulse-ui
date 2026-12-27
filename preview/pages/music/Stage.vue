<script setup lang="ts">
/* A big screen for a room: the cover's own colours behind, the sound as a wave, the words large. */
import { computed } from "vue"
import { LpCoverArt, LpLyrics, LpPlayerButton, LpPlayerSeek, type AudioPlayer } from "../../../src"

const props = defineProps<{ player: AudioPlayer }>()
const track = computed(() => props.player.track.value)
</script>

<template>
  <div class="relative isolate flex h-full flex-col justify-end gap-8 overflow-hidden bg-black p-8 text-white md:p-12">
    <LpCoverArt :src="track?.cover" :seed="track?.album" class="absolute inset-0 -z-1 aspect-auto size-full scale-125 rounded-none opacity-60 blur-3xl" />
    <span class="absolute inset-0 -z-1 bg-black/45" />
    <div class="grid min-h-0 flex-1 items-end gap-10 md:grid-cols-[18rem_1fr]">
      <LpCoverArt :src="track?.cover" :seed="track?.album" class="w-72 rounded-panel max-md:hidden" />
      <LpLyrics :player="player" size="lg" class="h-full max-h-80" :ui="{ line: 'text-3xl text-white/50 hover:text-white', current: 'text-white' }" />
    </div>
    <div class="flex items-center gap-6">
      <LpPlayerButton action="play" size="lg" :player="player" class="bg-white text-black hover:bg-white/90" />
      <div class="min-w-0 flex-1">
        <p class="truncate text-2xl font-semibold">{{ track?.title }} <span class="font-normal text-white/70">{{ track?.artist }}</span></p>
        <LpPlayerSeek variant="wave" :player="player" :ui="{ time: 'text-white/70' }" />
      </div>
    </div>
  </div>
</template>
