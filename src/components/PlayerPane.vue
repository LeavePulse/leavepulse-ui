<script setup lang="ts">
/* What a queue, lyrics or chapters button shows, the same in a popup, a drawer and beside the cover. */
import { useSlots } from "vue"
import { mergeClass } from "../composables/useMergedClass"
import LpChapterList from "./LpChapterList.vue"
import LpLyrics from "./LpLyrics.vue"
import LpScrollArea from "./LpScrollArea.vue"
import LpTrackList from "./LpTrackList.vue"
import type { PlayerScope, PlayerSlot } from "./playerParts"
import type { PlayerLabels } from "./playerProp"

defineProps<{ view: "queue" | "lyrics" | "chapters"; scope: PlayerScope; text: PlayerLabels; labels?: Partial<PlayerLabels>; large?: boolean; heading?: boolean; headingClass?: string; scrolls?: boolean }>()
defineSlots<{ panel?: PlayerSlot }>()
const slots = useSlots()
</script>

<template>
  <slot v-if="slots.panel" name="panel" v-bind="scope" />
  <LpLyrics v-else-if="view === 'lyrics'" :player="scope.player" :size="large ? 'lg' : 'md'" class="min-h-0 flex-1" :labels="labels" />
  <template v-else>
    <h2 v-if="heading" :class="mergeClass('shrink-0 px-3 pt-1.5 pb-2 text-sm font-semibold text-ink', headingClass)" data-part="heading">{{ text[view] }}</h2>
    <component :is="scrolls ? LpScrollArea : 'div'" class="min-h-0 flex-1">
      <LpTrackList v-if="view === 'queue'" queue :player="scope.player" :labels="labels" />
      <LpChapterList v-else :player="scope.player" :labels="labels" />
    </component>
  </template>
</template>
