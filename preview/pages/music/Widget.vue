<script setup lang="ts">
/* A tiny player for a dashboard or a desktop corner: round cover, three buttons, nothing else. */
import { LpCoverArt, LpPlayerButton, LpPlayerSeek, type AudioPlayer } from "../../../src"

const props = defineProps<{ player: AudioPlayer }>()
const track = props.player.track
</script>

<template>
  <div class="flex w-64 items-center gap-3 rounded-pill bg-surface-raised p-2 pe-4 shadow-panel">
    <div class="relative">
      <LpCoverArt :src="track?.cover" :seed="track?.album" class="size-16 rounded-full" />
      <span class="absolute inset-0 grid place-items-center rounded-full bg-black/40"><LpPlayerButton action="play" :player="player" class="size-11 bg-transparent text-white shadow-none hover:bg-white/15" /></span>
    </div>
    <div class="min-w-0 flex-1">
      <p class="truncate text-sm font-semibold text-ink">{{ track?.title }}</p>
      <LpPlayerSeek :player="player" times="none" :ui="{ progress: 'bg-ink', thumb: 'bg-ink' }" />
      <div class="-ms-2 flex"><LpPlayerButton action="previous" :player="player" class="size-8" /><LpPlayerButton action="next" :player="player" class="size-8" /></div>
    </div>
  </div>
</template>
