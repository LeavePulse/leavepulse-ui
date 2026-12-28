<script setup lang="ts">
/* What the player keeps for its listener: a track taken out by mistake, and the place in a long recording. */
import { LpButton, LpPlayerControls, LpPlayerSeek, LpTrackList, type AudioPlayer } from "../../../src"

defineProps<{ queue: AudioPlayer; shelf: AudioPlayer }>()
</script>

<template>
  <div class="grid gap-8 lg:grid-cols-2">
    <div class="flex min-w-0 flex-col gap-3">
      <div class="flex items-center justify-between gap-2">
        <p class="min-w-0 text-sm text-muted">Delete takes a row out; Ctrl+Z or the toast puts it back.</p>
        <LpButton size="sm" variant="outline" icon="lucide:undo-2" :disabled="!queue.undoable.value" @click="queue.undo()">Undo</LpButton>
      </div>
      <LpTrackList queue :player="queue" />
    </div>
    <div class="flex min-w-0 flex-col gap-3">
      <p class="text-sm text-muted">Go from one recording to the other: each goes on from its own minute, after a reload too.</p>
      <LpTrackList queue :player="shelf" />
      <LpPlayerSeek :player="shelf" times="sides" />
      <LpPlayerControls :player="shelf" :items="['previous', 'back', 'play', 'forward', 'next']" class="justify-center" />
    </div>
  </div>
</template>
