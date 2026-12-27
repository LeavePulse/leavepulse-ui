<script setup lang="ts">
/* What stands in one row of lyrics: the words, who sings behind them, and the same line in other languages (inside LpLyrics). */
import { computed } from "vue"
import { guessWords, type LyricRow } from "../composables/lyrics"
import type { UseLyrics } from "../composables/useLyrics"
import LyricWords from "./LyricWords.vue"

const props = defineProps<{
  row: LyricRow
  lit: boolean
  look: "line" | "word" | "letter"
  guess: boolean
  calm: boolean
  onFrame: UseLyrics["onFrame"]
  backingClass: string
}>()

const line = computed(() => props.row.line!)
const words = computed(() => {
  if (props.look === "line") return undefined
  return line.value.words ?? (props.guess && props.row.from !== undefined ? guessWords(line.value, props.row.to!) : undefined)
})
const by = computed(() => (props.look === "letter" && line.value.words ? "letter" : "word"))
</script>

<template>
  <span dir="auto" class="block [text-align:match-parent]">
    <LyricWords v-if="words?.length" :words="words" :lit="lit" :look="by" :on-frame="onFrame" :calm="calm" />
    <template v-else>{{ line.text }}</template>
  </span>
  <span v-for="(back, i) in line.backing" :key="i" dir="auto" :class="backingClass" data-part="backing">
    <LyricWords v-if="look !== 'line' && back.words?.length" :words="back.words" :lit="lit" look="word" :on-frame="onFrame" :calm="calm" />
    <template v-else>{{ back.text }}</template>
  </span>
</template>
