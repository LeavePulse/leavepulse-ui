<script setup lang="ts">
/* The site's own player, in the app shell's `player` slot: it stays while the pages change. */
import { LpButton, LpIcon, LpPlayerBar, useAudioPlayer } from "../../../src"
import { like, liked, soundOf } from "../../playground/support/music"

defineProps<{ hotkeys?: boolean }>()
const player = useAudioPlayer({ resolve: soundOf })
</script>

<template>
  <LpPlayerBar :player="player" position="static" :hotkeys="hotkeys" playing-from="Small Hours">
    <template #actions="{ track }">
      <LpButton variant="muted" square :class="['size-11 rounded-pill', track && liked.has(track.id) ? 'text-brand [&_path]:fill-current' : '']" :aria-pressed="!!track && liked.has(track.id)" aria-label="Like" @click="like(track?.id)"><LpIcon name="lucide:heart" :size="18" /></LpButton>
    </template>
  </LpPlayerBar>
</template>
