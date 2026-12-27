<script setup lang="ts">
/*
 * What is playing, in two lines, for LpPlayerBar and LpNowPlaying: the title,
 * and under it the artist, or what the player has to say instead (a wait, a
 * refusal, an error with "Try again"). A new track's lines fade in as the old
 * ones go, in the same place. Long names are cut, with the whole name in a tip.
 * `inline` puts both on one line, for a bar with the seek bar under them.
 */
import { computed } from "vue"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import LpButton from "./LpButton.vue"
import LpTruncate from "./LpTruncate.vue"
import { playerNotice, type PlayerLabels } from "./playerProp"
import { FADE } from "./videoMotion"

const props = defineProps<{ player: AudioPlayer; text: PlayerLabels; large?: boolean; live?: boolean; inline?: boolean }>()
const track = computed(() => props.player.track.value)
const notice = computed(() => playerNotice(props.player, props.text))
const failed = computed(() => props.player.status.value === "error")
</script>

<template>
  <div class="grid min-w-0 *:col-start-1 *:row-start-1">
    <Transition v-bind="FADE">
      <div :key="player.entry.value?.key ?? 'none'" class="min-w-0" :class="inline ? 'flex items-baseline gap-2' : large ? 'space-y-0.5' : 'leading-tight'">
        <LpTruncate :text="track?.title ?? text.nothing" :menu="false" class="font-semibold text-ink" :class="[large ? 'text-xl' : 'text-sm', inline ? 'min-w-0' : 'w-full']" :lines="large ? 2 : 1" />
        <div class="flex min-w-0 items-baseline gap-2" :class="inline ? 'max-w-[60%] shrink-0 text-sm' : large ? 'text-base' : 'text-xs'" :role="notice ? 'status' : undefined">
          <span v-if="notice" class="min-w-0 truncate" :class="failed ? 'text-danger' : 'text-muted-strong'" :title="notice">{{ notice }}</span>
          <span v-if="live && !notice && player.live.value" class="inline-flex shrink-0 items-center gap-1.5 font-medium text-ink"><span class="size-1.5 rounded-full bg-danger" aria-hidden="true" />{{ text.live }}</span>
          <LpTruncate v-if="!notice" :text="track ? (track.artist ?? track.album ?? '') : text.nothingHint" :menu="false" class="min-w-0 text-muted" />
          <LpButton v-if="failed" variant="link" class="relative z-1 shrink-0" :class="large ? 'text-sm' : 'text-xs'" @click.stop="player.retry()">{{ text.retry }}</LpButton>
        </div>
      </div>
    </Transition>
  </div>
</template>
