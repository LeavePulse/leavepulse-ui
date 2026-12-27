<script lang="ts">
export default { inheritAttrs: false }

/** The lyrics' parts, for its `ui` prop, `lpConfig({ ui: { lyrics } })` and `[data-part]` CSS. */
export type LyricsPart = "root" | "lines" | "line" | "current" | "backing" | "return"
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
 *   whole: no pace is invented unless `guess` asks for one.
 * - Two voices may be lit at once, the second on the far side; a backing line
 *   stands under its line with its own times.
 * - The next line is waited for by the clock, not looked for every frame.
 * - A right click on a line plays from it or copies it, or all of them.
 * - The `line` slot draws a line inside its button, `empty` stands in for
 *   "no lyrics", `return` for the button back.
 * - Lines are not read aloud as they change: they would talk over the song.
 */
import { computed, nextTick, onMounted, ref, watch } from "vue"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import type { LyricLine } from "../composables/lyrics"
import type { PlayerTrack } from "../composables/playerQueue"
import { useInView } from "../composables/useInView"
import { useLyrics } from "../composables/useLyrics"
import { usePrefersReducedMotion } from "../composables/useReducedMotion"
import { springEasing } from "../composables/useSpring"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useClipboard } from "../composables/useClipboard"
import LpButton from "./LpButton.vue"
import LpContextMenu from "./LpContextMenu.vue"
import LpEmptyState from "./LpEmptyState.vue"
import LpScrollArea from "./LpScrollArea.vue"
import LyricLineText from "./LyricLineText.vue"
import PlayerGlyph from "./PlayerGlyph.vue"
import { lineItems } from "./playerMenus"
import { useMenu, usePartScope, type PlayerMenu, type PlayerSlot } from "./playerParts"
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
    look?: "line" | "word" | "letter"
    /** Fill lines that know only their own time by a guess at the pace. */
    guess?: boolean
    /** Seconds to bring the words forward when they are late against the sound. */
    offset?: number
    /** A line's right-click menu: false for none, or a function that changes its items. */
    menu?: PlayerMenu
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, lines (the scrolled column), line, current, backing (sung behind a line), return (the button back to the current line). */
    ui?: UiOverrides<LyricsPart>
  }>(),
  { size: "md", look: "letter", menu: undefined },
)
const emit = defineEmits<{
  /** A line was pressed (its time in seconds). The player, when there is one, has already gone there. */
  (e: "seek", seconds: number): void
}>()

defineSlots<{
  /** What is inside a line; the press, the following and the reader's button stay. `far` is how many lines it is from the current one. */
  line?(props: { line: LyricLine; index: number; current: boolean; far: number; go: () => void }): unknown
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
const { lines, rows, timed, active, focus, onFrame, sync } = useLyrics({
  lyrics: () => props.lyrics,
  player: own.value ? player : undefined,
  time: () => props.time,
  offset: () => props.offset,
  watched: inView,
})
const calm = usePrefersReducedMotion()
const lit = computed(() => new Set(active.value))
/* Voices in the order they come in: the first keeps the near side, the next one the far side, and so on by turns. */
const voices = computed(() => [...new Set(rows.value.flatMap((row) => row.line?.voice ?? []))])
const far = (voice: string | undefined) => !!voice && voices.value.indexOf(voice) % 2 === 1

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
  viewport.scrollTo({ top: line.offsetTop - viewport.clientHeight * 0.32, behavior: "instant" })
  const moved = viewport.scrollTop - before
  if (!smooth || calm.value || !moved || !inView.value) return
  const top = viewport.scrollTop - viewport.clientHeight / 2 - Math.abs(moved)
  const bottom = viewport.scrollTop + viewport.clientHeight * 1.5 + Math.abs(moved)
  viewport.querySelectorAll<HTMLElement>("[data-line]").forEach((row) => {
    if (row.offsetTop > bottom || row.offsetTop + row.offsetHeight < top) return
    const delay = Math.min(6, Math.max(0, Number(row.dataset.line) - focus.value)) * 35
    row.animate([{ translate: `0 ${moved}px` }, { translate: "0 0" }], { duration, easing, delay, fill: "backwards", composite: "add" })
  })
}
function resume() {
  following.value = true
  scrollToCurrent()
}
function go(seconds: number | undefined) {
  if (seconds === undefined) return
  if (own.value) player.seek(seconds)
  emit("seek", seconds)
  following.value = true
  sync()
  scrollToCurrent()
}
const letGo = () => void (timed.value && (following.value = false))
const lineScope = (line: LyricLine, index: number) => ({ line, index, current: lit.value.has(index), far: index - focus.value, go: () => go(line.time) })

/* One menu for all the lines, about the one that was pressed. */
const { copy } = useClipboard()
const pressed = ref(-1)
const point = (event: Event) => void (pressed.value = Number((event.target as Element).closest?.("[data-line]")?.getAttribute("data-line") ?? -1))
const items = useMenu("line", () => props.menu, () => {
  const line = rows.value[pressed.value]?.line
  const say = (words: string) => void copy(words, { toast: text.value.copied, errorToast: text.value.copyFailed })
  const whole = lines.value.map((one) => one.text).join("\n")
  return line ? lineItems({ text: text.value, copy: say }, line.text, whole, line.time === undefined ? undefined : () => go(line.time)) : []
}, scope)
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"])

onMounted(() => {
  watch(focus, () => following.value && void nextTick(() => scrollToCurrent()))
  watch(rows, () => {
    following.value = true
    void nextTick(() => scrollToCurrent(false))
  })
  void nextTick(() => scrollToCurrent(false))
})

const ui = useUi<LyricsPart>(
  "lyrics",
  () => ({
    root: "relative flex min-h-0 flex-col",
    lines: `flex flex-col items-start ${props.size === "lg" ? "gap-1 text-2xl leading-snug @max-md:text-xl" : "gap-0.5 text-base"} ${timed.value ? "pb-[45vh] font-semibold" : "py-4 text-base! font-normal"}`,
    line: "w-full rounded-control px-3 py-1.5 text-start text-pretty outline-none transition-colors duration-(--duration-slow) ease-(--ease-emphasized) motion-reduce:transition-none",
    current: "text-ink",
    backing: "block pt-0.5 [text-align:match-parent] text-[0.72em] leading-snug font-medium",
    return: "absolute bottom-4 start-1/2 -translate-x-1/2 rtl:translate-x-1/2",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="el" :class="rootClass" v-bind="rest" data-lp-lyrics data-part="root" @keydown="SCROLL_KEYS.has($event.key) && letGo()">
    <slot v-if="!rows.length" name="empty" v-bind="scope">
    <LpEmptyState class="my-auto" :title="text.noLyrics">
      <template #media><span class="grid size-12 place-items-center rounded-pill bg-surface-soft text-muted"><PlayerGlyph name="lyrics" :size="22" /></span></template>
    </LpEmptyState>
    </slot>
    <LpScrollArea v-else ref="area" instant class="min-h-0 flex-1 @container" @wheel.passive="letGo" @touchmove.passive="letGo">
      <LpContextMenu :items="items" always no-hint>
      <div :class="ui.lines" data-part="lines" @contextmenu.capture="point" @pointerdown.capture="point">
        <template v-for="(row, index) in rows" :key="index">
          <p v-if="!row.line" :data-line="index" :class="[ui.line, lit.has(index) ? ui.current : 'text-muted']" data-part="line">♪</p>
          <button
            v-else-if="row.from !== undefined"
            type="button"
            :data-line="index"
            :class="[ui.line, 'cursor-pointer hover:bg-ink/[0.05] focus-visible:ring-2 focus-visible:ring-ring', far(row.line.voice) ? 'ps-[12%] text-end' : voices.length > 1 ? 'pe-[12%]' : '', lit.has(index) ? ui.current : 'text-muted']"
            :aria-current="lit.has(index) ? 'true' : undefined"
            data-part="line"
            @click="go(row.line.time)"
          ><slot name="line" v-bind="lineScope(row.line, index)"><LyricLineText :row="row" :lit="lit.has(index)" :look="look" :guess="guess" :calm="calm" :on-frame="onFrame" :backing-class="ui.backing" /></slot></button>
          <p v-else :data-line="index" :class="[ui.line, 'min-h-6 py-0.5 text-ink']" data-part="line"><slot name="line" v-bind="lineScope(row.line, index)"><span dir="auto" class="block [text-align:match-parent]">{{ row.line.text }}</span></slot></p>
        </template>
      </div>
      </LpContextMenu>
    </LpScrollArea>
    <Transition v-bind="FADE_SCALE">
      <div v-if="timed && !following" :class="ui.return" data-part="return">
        <slot name="return" :resume="resume"><LpButton size="sm" variant="soft" class="rounded-pill bg-surface-raised shadow-panel" @click="resume">{{ text.toCurrentLine }}</LpButton></slot>
      </div>
    </Transition>
  </div>
</template>
