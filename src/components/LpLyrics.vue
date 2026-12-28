<script lang="ts">
export default { inheritAttrs: false, appDefaults: true }

/** The lyrics' parts, for its `ui` prop, `lpConfig({ ui: { lyrics } })` and `[data-part]` CSS. */
export type LyricsPart = "root" | "lines" | "line" | "current" | "backing" | "beside" | "voice" | "tools" | "return"
</script>

<script setup lang="ts">
/*
 * Lyrics that follow the song.
 *
 *   <LpLyrics />                          the current track's `lyrics`
 *   <LpLyrics :lyrics="lrc" :time="t" @seek="..." />   without a player
 *
 * - The line being sung is bright and stands about a third of the way down;
 *   pressing a line goes to it. Text without times is simply there to read.
 * - It never fights the reader: a wheel, a finger or a key that scrolls it
 *   stops the following, and a "Back to the current line" button appears. The
 *   button, a press on a line, or a new track picks the following up again.
 *   It does not come back by a timer, which would pull away a line someone is
 *   still reading.
 * - Words with times of their own fill as they are sung, and a word held long
 *   swells by its letters. A line that only knows its own time lights up
 *   whole: no pace is invented unless `estimateWords` asks for one.
 * - Two voices may be lit at once, the second on the far side; a backing line
 *   stands under its line with its own times.
 * - A translation or the sound in another alphabet stands under its line, or
 *   in a second column of a wide box (`columns`); the reader picks which.
 * - A pause of four seconds or more is counted down by three dots.
 * - The next line is waited for by the clock, not looked for every frame.
 * - A right click on a line plays from it or copies it, or all of them.
 * - The `word`, `backing` and `line` slots draw their part with its progress,
 *   the press and the following stay; `empty` stands in for
 *   "no lyrics", `return` for the button back.
 * - Lines are not read aloud as they change: they would talk over the song.
 */
import { computed, nextTick, onMounted, ref, watch } from "vue"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useLabels } from "../composables/useLpConfig"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import type { LyricBacking, LyricLine, LyricVoice, LyricWord } from "../composables/lyrics"
import { paced } from "../composables/motionLevel"
import type { PlayerTrack } from "../composables/playerQueue"
import { useInView } from "../composables/useInView"
import { useLyrics } from "../composables/useLyrics"
import { useLocale } from "../composables/useLocale"
import { usePrefersReducedMotion } from "../composables/useReducedMotion"
import { useResizeObserver } from "../composables/useResizeObserver"
import { springEasing } from "../composables/useSpring"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useClipboard } from "../composables/useClipboard"
import { useWakeLock } from "../composables/useWakeLock"
import LpButton from "./LpButton.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpDropdownMenu from "./LpDropdownMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpScrollArea from "./LpScrollArea.vue"
import LyricLineText from "./LyricLineText.vue"
import LyricProgress from "./LyricProgress"
import LyricWait from "./LyricWait.vue"
import PlayerEmpty from "./PlayerEmpty.vue"
import { lineItems } from "./playerMenus"
import { useMenu, usePartScope, usePlace, type PlayerMenu, type PlayerSlot } from "./playerParts"
import { PLAYER_LABELS, playerOf, type PlayerLabels } from "./playerProp"
import { FADE_SCALE } from "./videoMotion"

const props = withDefaults(
  defineProps<{
    /** LRC text, plain text or lines. Left out, the current track's own. */
    lyrics?: PlayerTrack["lyrics"]
    /** Seconds, for lyrics shown without a player. */
    time?: number
    player?: AudioPlayer
    /** Size of the words: `lg` for a full view. */
    size?: "md" | "lg"
    /** How the singing is shown where the words have times: a whole line, word by word, or with the letters of a held word moving too. */
    variant?: "line" | "word" | "letter"
    /** Fill lines that know only their own time by an estimate of the pace. */
    estimateWords?: boolean
    /** Seconds to bring the words forward when they are late against the sound. */
    offset?: number
    /** What a press goes to: the line, or the word under the pointer when it has a time. */
    press?: "line" | "word"
    /** Put a translation in a second column when the box is wide enough, not under the line. */
    columns?: boolean
    /** Who the voices are, by their name in the lyrics: the name to show, a colour, a side. */
    voices?: Readonly<Record<string, LyricVoice>>
    /** A line's right-click menu: false for none, or a function that changes its items. */
    menu?: PlayerMenu
    /** The screen stays on while the words are open and the music plays (default true). */
    keepAwake?: boolean
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, lines (the scrolled column), line, current (the line being sung, its timed words too; what is still ahead in it is `--lp-lyric-ahead`), backing (sung behind a line), beside (a translation or another alphabet), voice (who sings, over their first line), tools (the languages button), return (the button back to the current line). */
    ui?: UiOverrides<LyricsPart>
  }>(),
  { size: "md", variant: "letter", press: "line", voices: undefined, menu: undefined, keepAwake: undefined },
)
const emit = defineEmits<{
  /** A line was pressed (its time in seconds). The player, when there is one, has already gone there. */
  (e: "seek", seconds: number): void
}>()

/** Languages shown beside the lines, by their code in the lyrics; `roman` for the sound in another alphabet. */
const languages = defineModel<readonly string[]>("languages", { default: () => [] })

const slots = defineSlots<{
  /** One word; `progress` is how much of it has been sung, 0 to 1. */
  word?(props: { word: LyricWord; progress: number }): unknown
  /** The words sung behind a line. */
  backing?(props: { backing: LyricBacking; progress: number }): unknown
  /** What is inside a line; the press, the following and the reader's button stay. `far` is how many lines it is from the current one. */
  line?(props: { line: LyricLine; index: number; current: boolean; far: number; progress: number; go: () => void }): unknown
  /** In place of "no lyrics". */
  empty?: PlayerSlot
  /** In place of the button back to the current line. */
  return?(props: { resume: () => void }): unknown
}>()

const player = playerOf(props.player)
const scope = usePartScope(player)
const own = computed(() => props.time === undefined)
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)
const { el, inView } = useInView({ idle: false, rootMargin: "20%" })
const { lines, rows, timed, active, focus, onFrame, refresh } = useLyrics({
  lyrics: () => props.lyrics,
  player: own.value ? player : undefined,
  time: () => props.time,
  offset: () => props.offset,
  enabled: inView,
})
const place = usePlace()
useWakeLock(() => own.value && (props.keepAwake ?? place?.keepAwake?.value ?? true) && inView.value && lines.value.length > 0 && player.status.value === "playing")
const calm = usePrefersReducedMotion()
const lit = computed(() => new Set(active.value))
/* Voices in the order they come in: the first keeps the near side, the next one the far side, and so on by turns. */
const singers = computed(() => [...new Set(rows.value.flatMap((row) => row.line?.voice ?? []))])
const far = (voice: string | undefined) => {
  if (!voice) return false
  const side = props.voices?.[voice]?.side
  return side ? side === "end" : singers.value.indexOf(voice) % 2 === 1
}
/** The name over a line whose voice has just come in; the bare marks of the format (v1, F) are not names. */
function nameAt(index: number): string | undefined {
  const voice = rows.value[index]?.line?.voice
  if (!voice) return undefined
  for (let i = index - 1; i >= 0; i--) {
    const before = rows.value[i]!.line
    if (before) {
      if (before.voice === voice) return undefined
      break
    }
  }
  return props.voices?.[voice]?.name ?? (/^(?:v\d+|[fmd])$/i.test(voice) ? undefined : voice)
}

/* What there is to show beside the lines, and the menu that picks it. */
const locale = useLocale()
const offered = computed(() => {
  const codes = new Set<string>()
  for (const line of lines.value) {
    if (line.roman) codes.add("roman")
    for (const code in line.translations) codes.add(code)
  }
  return [...codes]
})
function languageName(code: string): string {
  if (code === "roman") return text.value.pronunciation
  try {
    return (code && new Intl.DisplayNames(locale.value ?? [], { type: "language" }).of(code)) || text.value.translation
  } catch {
    return code
  }
}
const languageItems = computed<ContextMenuItemDef[]>(() =>
  offered.value.map((code) => {
    const checked = languages.value.includes(code)
    return { label: languageName(code), checked, onSelect: () => (languages.value = checked ? languages.value.filter((one) => one !== code) : [...languages.value, code]) }
  }),
)

const area = ref<{ viewportEl: HTMLElement | null } | null>(null)
const following = ref(true)

const { easing, duration } = springEasing(6)
/**
 * The column jumps to its place at once and each line glides there on a spring of
 * its own, the lower the later. The glides add up, so a new one joins those still running.
 */
function scrollToCurrent(smooth = true) {
  const viewport = area.value?.viewportEl
  const line = viewport?.querySelector<HTMLElement>(`[data-line="${Math.max(0, focus.value)}"]`)
  if (!viewport || !line) return
  const before = viewport.scrollTop
  // Lines sung together are all kept in sight: a tall set stands higher, never over the top edge.
  const last = viewport.querySelector<HTMLElement>(`[data-line="${active.value.at(-1) ?? -1}"]`) ?? line
  const rest = line.offsetTop - viewport.clientHeight * 0.32
  const low = last.offsetTop + last.offsetHeight - viewport.clientHeight * 0.9
  viewport.scrollTo({ top: Math.min(Math.max(rest, low), line.offsetTop - 8), behavior: "instant" })
  const moved = viewport.scrollTop - before
  if (!smooth || calm.value || !moved || !inView.value) return
  const top = viewport.scrollTop - viewport.clientHeight / 2 - Math.abs(moved)
  const bottom = viewport.scrollTop + viewport.clientHeight * 1.5 + Math.abs(moved)
  viewport.querySelectorAll<HTMLElement>("[data-line]").forEach((row) => {
    if (row.offsetTop > bottom || row.offsetTop + row.offsetHeight < top) return
    const delay = Math.min(6, Math.max(0, Number(row.dataset.line) - focus.value)) * 35
    row.animate([{ translate: `0 ${moved}px` }, { translate: "0 0" }], { duration: paced(duration), easing, delay: paced(delay), fill: "backwards", composite: "add" })
  })
}
function resume() {
  following.value = true
  scrollToCurrent()
}
/** Where a press on a line leads: its own time, or that of the word under the pointer. */
function goFrom(event: MouseEvent, line: LyricLine) {
  const word = props.press === "word" ? (event.target as Element).closest?.("[data-at]") : null
  go(word ? Number(word.getAttribute("data-at")) : line.start)
}
function go(seconds: number | undefined) {
  if (seconds === undefined) return
  if (own.value) player.seek(seconds)
  emit("seek", seconds)
  following.value = true
  refresh()
  scrollToCurrent()
}
const letGo = () => void (timed.value && (following.value = false))
const lineScope = (line: LyricLine, index: number) => ({ line, index, current: lit.value.has(index), far: index - focus.value, go: () => go(line.start) })

/* One menu for all the lines, about the one that was pressed. */
const { copy } = useClipboard()
const pressed = ref(-1)
const point = (event: Event) => void (pressed.value = Number((event.target as Element).closest?.("[data-line]")?.getAttribute("data-line") ?? -1))
const items = useMenu("line", () => props.menu, () => {
  const line = rows.value[pressed.value]?.line
  const say = (words: string) => void copy(words, { toast: text.value.copied, errorToast: text.value.copyFailed })
  const whole = lines.value.map((one) => one.text).join("\n")
  return line ? lineItems({ text: text.value, copy: say }, line.text, whole, line.start === undefined ? undefined : () => go(line.start)) : []
}, scope)
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"])

onMounted(() => {
  watch([focus, active], () => following.value && void nextTick(() => scrollToCurrent()))
  watch([languages, () => props.columns], () => following.value && void nextTick(() => scrollToCurrent(false)))
  watch(rows, () => {
    following.value = true
    void nextTick(() => scrollToCurrent(false))
  })
  void nextTick(() => scrollToCurrent(false))
})
/* A font that has just come, a turned phone, a pane dragged wider: the lines take other heights, and the current one its place again. */
const column = ref<HTMLElement | null>(null)
useResizeObserver(column, () => following.value && scrollToCurrent(false))
useResizeObserver(el, () => following.value && scrollToCurrent(false))

const ui = useUi<LyricsPart>(
  "lyrics",
  () => ({
    // Sides are the page's and named outright: a line in another script has a direction of its own, and `start` would follow that.
    root: "relative flex min-h-0 flex-col",
    // Firefox anchors its scroll to a line that is still gliding, and would scroll twice as far.
    lines: `flex flex-col items-start [overflow-anchor:none] ${props.size === "lg" ? "gap-1 text-2xl leading-snug @max-md:text-xl" : "gap-0.5 text-base"} ${offered.value.length ? "pe-10" : ""} ${timed.value ? "pb-[45vh] font-semibold" : "py-4 text-base! font-normal"}`,
    line: "w-full rounded-control px-3 py-1.5 text-left rtl:text-right data-[side=start]:pe-[12%] data-[side=end]:ps-[12%] data-[side=end]:text-right rtl:data-[side=end]:text-left text-pretty outline-none transition-[color,background-color] [transition-duration:var(--duration-slow),var(--duration-medium)] ease-(--ease-emphasized) motion-reduce:transition-none",
    current: "text-ink",
    backing: "block pt-0.5 text-[0.72em] leading-snug font-medium transition-[scale,opacity] duration-(--duration-slow) ease-(--ease-emphasized) not-data-lit:scale-[0.96] ltr:origin-left rtl:origin-right motion-reduce:transition-none motion-reduce:scale-none",
    beside: "block pt-0.5 text-[0.66em] leading-snug font-medium text-muted",
    voice: "block px-3 pt-3 text-xs font-medium text-muted",
    tools: "absolute top-1 end-3 z-1",
    return: "absolute bottom-4 start-1/2 -translate-x-1/2 rtl:translate-x-1/2",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
/** A line's own colour beats the kit's muted one, and the current line's beats both. Its timed words follow it. */
const lineClass = (current: boolean) => (current ? mergeClass(ui.value.line, ui.value.current) : mergeClass("text-muted", ui.value.line))
</script>

<template>
  <div ref="el" :class="rootClass" data-lp-lyrics data-part="root" @keydown="SCROLL_KEYS.has($event.key) && letGo()" v-bind="rest">
    <slot v-if="!rows.length" name="empty" v-bind="scope">
    <PlayerEmpty name="lyrics" class="my-auto" :title="text.noLyrics" />
    </slot>
    <LpScrollArea v-else ref="area" instant class="min-h-0 flex-1 @container" @wheel.passive="letGo" @touchmove.passive="letGo">
      <LpContextMenu :items="items" always no-hint>
      <div ref="column" :class="ui.lines" data-part="lines" @contextmenu.capture="point" @pointerdown.capture="point">
        <template v-for="(row, index) in rows" :key="index">
          <span v-if="nameAt(index)" :class="[ui.voice, far(row.line?.voice) ? 'self-end' : '']" data-part="voice">{{ nameAt(index) }}</span>
          <p v-if="!row.line" :data-line="index" :class="lineClass(true)" data-part="line"><LyricWait :start="row.from" :end="row.to" :lit="lit.has(index)" :on-frame="onFrame" :calm="calm" /></p>
          <button
            v-else-if="row.from !== undefined"
            type="button"
            :data-line="index"
            :data-side="singers.length > 1 ? (far(row.line.voice) ? 'end' : 'start') : undefined"
            :class="[lineClass(lit.has(index)), 'cursor-pointer hover:bg-ink/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset']"
            :style="voices?.[row.line.voice ?? '']?.color ? { '--color-ink': voices[row.line.voice!]!.color } : undefined"
            :aria-current="lit.has(index) ? 'true' : undefined"
            data-part="line"
            @click="goFrom($event, row.line)"
          ><LyricProgress v-if="slots.line" v-slot="{ progress }" :start="row.from" :end="row.to" :lit="lit.has(index)" :on-frame="onFrame"><slot name="line" v-bind="lineScope(row.line, index)" :progress="progress" /></LyricProgress>
            <LyricLineText v-else :row="row" :lit="lit.has(index)" :variant="variant" :estimate-words="estimateWords" :calm="calm" :on-frame="onFrame" :backing-class="ui.backing" :beside-class="ui.beside" :beside="languages" :columns="columns">
              <template v-if="slots.word" #word="given"><slot name="word" v-bind="given" /></template>
              <template v-if="slots.backing" #backing="given"><slot name="backing" v-bind="given" /></template>
            </LyricLineText></button>
          <p v-else :data-line="index" :class="mergeClass('text-ink', ui.line, 'min-h-6 py-0.5')" data-part="line"><slot name="line" v-bind="lineScope(row.line, index)" :progress="0"><span dir="auto" class="block">{{ row.line.text }}</span></slot></p>
        </template>
      </div>
      </LpContextMenu>
    </LpScrollArea>
    <div v-if="offered.length" :class="ui.tools" data-part="tools">
      <LpDropdownMenu :items="languageItems" :title="text.languages">
        <template #trigger><LpButton size="sm" variant="ghost" square :aria-label="text.languages" :title="text.languages"><LpIcon name="lucide:languages" :size="18" /></LpButton></template>
      </LpDropdownMenu>
    </div>
    <Transition v-bind="FADE_SCALE">
      <div v-if="timed && !following" :class="ui.return" data-part="return">
        <slot name="return" :resume="resume"><LpButton size="sm" variant="soft" class="rounded-pill bg-surface-raised shadow-panel" @click="resume">{{ text.toCurrentLine }}</LpButton></slot>
      </div>
    </Transition>
  </div>
</template>
