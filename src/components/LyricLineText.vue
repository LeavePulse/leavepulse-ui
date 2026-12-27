<script setup lang="ts">
/* What stands in one row of lyrics: the words, who sings behind them, and the same line in other languages (inside LpLyrics). */
import { computed } from "vue"
import { guessWords, type LyricBacking, type LyricRow, type LyricWord } from "../composables/lyrics"
import type { UseLyrics } from "../composables/useLyrics"
import LyricProgress from "./LyricProgress"
import LyricWords from "./LyricWords.vue"

const props = defineProps<{
  row: LyricRow
  lit: boolean
  look: "line" | "word" | "letter"
  guess: boolean
  calm: boolean
  onFrame: UseLyrics["onFrame"]
  backingClass: string
  besideClass: string
  /** Languages to show with the line; `roman` for how it sounds. */
  beside: readonly string[]
  /** In a column of their own instead of under the line, where the box is wide enough. */
  columns: boolean
}>()
const slots = defineSlots<{
  word?(props: { word: LyricWord; progress: number }): unknown
  backing?(props: { backing: LyricBacking; progress: number }): unknown
}>()

const line = computed(() => props.row.line!)
const words = computed(() => {
  if (props.look === "line") return undefined
  return line.value.words ?? (props.guess && props.row.from !== undefined ? guessWords(line.value, props.row.to!) : undefined)
})
const by = computed(() => (props.look === "letter" && line.value.words ? "letter" : "word"))
const others = computed(() =>
  props.beside.flatMap((lang) => {
    const text = lang === "roman" ? line.value.roman : line.value.translations?.[lang]
    return text ? [{ lang, text }] : []
  }),
)
</script>

<template>
  <span :class="['block', columns && others.length ? '@3xl:grid @3xl:grid-cols-2 @3xl:gap-x-8' : '']">
    <span class="block min-w-0 [text-align:match-parent]">
      <span dir="auto" class="block [text-align:match-parent]">
        <template v-if="slots.word && words?.length"><template v-for="(word, i) in words" :key="i"><LyricProgress v-slot="{ progress }" :start="word.start" :end="word.end" :lit="lit" :on-frame="onFrame"><slot name="word" :word="word" :progress="progress" /></LyricProgress>{{ word.joined ? "" : " " }}</template></template>
        <LyricWords v-else-if="words?.length" :words="words" :lit="lit" :look="by" :on-frame="onFrame" :calm="calm" />
        <template v-else>{{ line.text }}</template>
      </span>
      <span v-for="(back, i) in line.backing" :key="i" dir="auto" :class="backingClass" :data-lit="lit || undefined" data-part="backing">
        <LyricProgress v-if="slots.backing" v-slot="{ progress }" :start="back.time ?? row.from" :end="back.end ?? row.to" :lit="lit" :on-frame="onFrame"><slot name="backing" :backing="back" :progress="progress" /></LyricProgress>
        <LyricWords v-else-if="look !== 'line' && back.words?.length" :words="back.words" :lit="lit" look="word" :on-frame="onFrame" :calm="calm" />
        <template v-else>{{ back.text }}</template>
      </span>
    </span>
    <span v-if="others.length" class="block min-w-0 [text-align:match-parent]">
      <span v-for="other in others" :key="other.lang" dir="auto" :lang="other.lang === 'roman' ? undefined : other.lang || undefined" :class="besideClass" data-part="beside">{{ other.text }}</span>
    </span>
  </span>
</template>
