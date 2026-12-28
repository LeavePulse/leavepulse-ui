<script lang="ts">
export default { inheritAttrs: false }

/** The chapter list's parts, for its `ui` prop, `lpConfig({ ui: { chapterList } })` and `[data-part]` CSS. */
export type ChapterListPart = "root" | "row" | "current" | "time" | "title" | "rail" | "bar"
</script>

<script setup lang="ts">
/*
 * The chapters of a podcast or an audiobook: press one to go to it.
 *
 *   <LpChapterList />                      the current track's `chapters`
 *   <LpChapterList :chapters="list" @select="..." />
 *
 * The one being played is marked by the brand on its title, with a line under
 * it for how far it is. Up, Down, Home and End go from chapter to chapter.
 */
import { computed, ref } from "vue"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import type { PlayerChapter } from "../composables/playerQueue"
import { rowStep } from "../composables/rowKeys"
import { scrollToElement } from "../composables/scroll"
import { useLabels } from "../composables/useLpConfig"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import PlayerEmpty from "./PlayerEmpty.vue"
import { usePartScope, type PlayerSlot } from "./playerParts"
import { PLAYER_LABELS, playerOf, type PlayerLabels } from "./playerProp"
import { formatTime } from "./timeSpan"

const props = defineProps<{
  /** Left out, the current track's own. */
  chapters?: readonly PlayerChapter[]
  player?: AudioPlayer
  labels?: Partial<PlayerLabels>
  /** Classes for the parts: root, row, current (the row being played), time, title, rail (the line under the current one), bar (how far it is). */
  ui?: UiOverrides<ChapterListPart>
}>()
const emit = defineEmits<{
  /** A chapter was pressed; the player has already gone there. */
  (e: "select", chapter: PlayerChapter, index: number): void
}>()
defineSlots<{
  /** The inside of a row; the press stays. `progress` is how far the current one is, from 0 to 1. */
  chapter?(props: { chapter: PlayerChapter; index: number; current: boolean; progress: number; go: () => void }): unknown
  /** After the title: a length, a mark. */
  trailing?(props: { chapter: PlayerChapter; index: number; current: boolean }): unknown
  /** In place of "no chapters". */
  empty?: PlayerSlot
}>()

const player = playerOf(props.player)
const scope = usePartScope(player)
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)
const list = computed(() => props.chapters ?? player.chapters.value)
const progress = computed(() => {
  const at = player.chapter.value
  const start = list.value[at]?.start ?? 0
  const end = list.value[at + 1]?.start ?? player.duration.value
  return end > start ? Math.min(1, Math.max(0, (player.time.value - start) / (end - start))) : 0
})
function go(chapter: PlayerChapter, index: number) {
  player.seek(chapter.start)
  emit("select", chapter, index)
}

const listEl = ref<HTMLElement | null>(null)
const rowAt = (index: number) => listEl.value?.children[index]?.querySelector<HTMLElement>("[data-part=row]")
function onKeydown(event: KeyboardEvent) {
  const at = [...(listEl.value?.children ?? [])].findIndex((row) => row.contains(event.target as Node))
  const to = at < 0 ? null : rowStep(event, at, list.value.length - 1)
  if (to !== null) rowAt(to)?.focus()
}
defineExpose({
  /** Scrolls the chapter being played into view. */
  scrollToCurrent: () => scrollToElement(rowAt(player.chapter.value), { block: "center" }),
})

const ui = useUi<ChapterListPart>(
  "chapterList",
  () => ({
    root: "m-0 flex list-none flex-col gap-0.5 p-0",
    row: "group/chapter relative flex min-h-11 w-full items-center gap-4 overflow-hidden rounded-tile px-3 py-2 text-start text-sm text-ink outline-none transition-[background-color,box-shadow,color] duration-(--duration-medium) ease-(--ease-settle) motion-reduce:transition-none hover:bg-ink/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
    current: "text-brand",
    time: "w-14 shrink-0 text-end tabular-nums text-muted transition-colors duration-(--duration-medium) group-hover/chapter:text-muted-strong motion-reduce:transition-none",
    title: "min-w-0 flex-1 text-pretty font-medium",
    rail: "absolute inset-x-3 bottom-1 h-0.5 overflow-hidden rounded-full bg-ink/10",
    bar: "block h-full origin-left bg-brand transition-transform duration-(--duration-medium) ease-linear rtl:origin-right motion-reduce:transition-none",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <slot v-if="!list.length" name="empty" v-bind="scope"><PlayerEmpty name="chapters" :title="text.noChapters" /></slot>
  <ol v-else ref="listEl" :class="rootClass" :aria-label="text.chapters" data-lp-chapter-list data-part="root" v-bind="rest" @keydown="onKeydown">
    <li v-for="(chapter, index) in list" :key="index">
      <button type="button" :class="mergeClass(ui.row, index === player.chapter.value ? ui.current : '')" :aria-current="index === player.chapter.value ? 'true' : undefined" data-part="row" @click="go(chapter, index)">
        <slot name="chapter" :chapter="chapter" :index="index" :current="index === player.chapter.value" :progress="index === player.chapter.value ? progress : 0" :go="() => go(chapter, index)">
        <span :class="ui.time" data-part="time">{{ formatTime(chapter.start * 1000, "clock") }}</span>
        <span :class="ui.title" data-part="title">{{ chapter.title }}</span>
        <slot name="trailing" :chapter="chapter" :index="index" :current="index === player.chapter.value" />
        <span v-if="index === player.chapter.value" :class="ui.rail" data-part="rail" aria-hidden="true"><span :class="ui.bar" data-part="bar" :style="{ transform: `scaleX(${progress})` }" /></span>
        </slot>
      </button>
    </li>
  </ol>
</template>
