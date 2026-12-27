<script setup lang="ts">
/*
 * What is playing, in two lines, for LpPlayerBar and LpNowPlaying: the title,
 * and under it the artist, or what the player has to say instead (a wait, a
 * refusal, an error with "Try again"). A new track's lines fade in as the old
 * ones go, in the same place. Long names are cut, with the whole name in a tip.
 * `inline` puts both on one line, for a bar with the seek bar under them.
 */
import { computed, useSlots } from "vue"
import { mergeClass } from "../composables/useMergedClass"
import LpButton from "./LpButton.vue"
import LpTruncate from "./LpTruncate.vue"
import type { PlayerScope, PlayerSlot } from "./playerParts"
import type { PlayerLabels } from "./playerProp"
import { FADE } from "./videoMotion"
import type { TitlePart } from "./playerParts"

const props = defineProps<{ scope: PlayerScope; text: PlayerLabels; large?: boolean; live?: boolean; inline?: boolean; ui?: Partial<Record<TitlePart, string>> }>()
defineSlots<{
  /** In place of the two lines, with the change from track to track kept. */
  lines?: PlayerSlot
  /** In place of what the player has to say (a wait, an error). */
  notice?: PlayerSlot
  /** In place of the mark of a stream. */
  live?: PlayerSlot
}>()
const slots = useSlots()
const track = computed(() => props.scope.track)
const notice = computed(() => props.scope.notice)
const failed = computed(() => props.scope.status === "error")
</script>

<template>
  <div class="grid min-w-0 *:col-start-1 *:row-start-1">
    <Transition v-bind="FADE">
      <div :key="scope.player.entry.value?.key ?? 'none'" class="min-w-0" :class="inline ? 'flex items-baseline gap-2' : large ? 'space-y-0.5' : 'leading-tight'">
        <slot v-if="slots.lines" name="lines" v-bind="scope" />
        <template v-else>
        <LpTruncate :text="track?.title ?? text.nothing" :menu="false" dir="auto" :class="mergeClass('font-semibold text-ink', large ? 'text-xl' : 'text-sm', inline ? 'min-w-0' : 'flex w-fit', ui?.title)" data-part="title" :lines="large ? 2 : 1" />
        <div class="flex min-w-0 items-baseline gap-x-2" :class="inline ? 'max-w-[60%] shrink-0 text-sm' : large ? 'text-base' : 'text-xs'" :role="notice ? 'status' : undefined">
          <slot v-if="notice && slots.notice" name="notice" v-bind="scope" />
          <slot v-else-if="live && !notice && scope.live && slots.live" name="live" v-bind="scope" />
          <LpTruncate v-else-if="notice" :text="notice" :menu="false" :class="mergeClass('min-w-0', failed ? 'text-danger' : 'text-muted-strong', ui?.notice)" data-part="notice" />
          <span v-else-if="live && scope.live" :class="mergeClass('inline-flex shrink-0 items-center gap-1.5 font-medium text-ink', ui?.live)" data-part="live"><span class="size-1.5 rounded-full bg-danger" aria-hidden="true" />{{ text.live }}</span>
          <LpTruncate v-if="!notice" :text="track ? (track.artist ?? track.album ?? '') : text.nothingHint" :menu="false" dir="auto" :class="mergeClass('min-w-0 text-muted', ui?.artist)" data-part="artist" />
          <LpButton v-if="failed && !slots.notice" variant="link" class="relative z-1 shrink-0" :class="large ? 'text-sm' : 'text-xs'" @click.stop="scope.retry()">{{ text.retry }}</LpButton>
        </div>
        </template>
      </div>
    </Transition>
  </div>
</template>
