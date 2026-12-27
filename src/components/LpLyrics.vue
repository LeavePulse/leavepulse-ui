<script lang="ts">
export default { inheritAttrs: false }

/** The lyrics' parts, for its `ui` prop, `lpConfig({ ui: { lyrics } })` and `[data-part]` CSS. */
export type LyricsPart = "root" | "lines" | "line" | "current" | "return"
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
 * - The next line is waited for by the clock, not looked for every frame.
 * - A right click on a line plays from it or copies it, or all of them.
 * - The `line` slot draws a line inside its button, `empty` stands in for
 *   "no lyrics", `return` for the button back.
 * - Lines are not read aloud as they change: they would talk over the song.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { prefersReducedMotion } from "../composables/easing"
import { nodeWindow } from "../composables/realm"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { lineAt, parseLyrics, type LyricLine, type PlayerTrack } from "../composables/playerQueue"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useClipboard } from "../composables/useClipboard"
import LpButton from "./LpButton.vue"
import LpContextMenu from "./LpContextMenu.vue"
import LpEmptyState from "./LpEmptyState.vue"
import LpScrollArea from "./LpScrollArea.vue"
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
    /** A line's right-click menu: false for none, or a function that changes its items. */
    menu?: PlayerMenu
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, lines (the scrolled column), line, current, return (the button back to the current line). */
    ui?: UiOverrides<LyricsPart>
  }>(),
  { size: "md", menu: undefined },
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
const lines = computed(() => parseLyrics(props.lyrics ?? (own.value ? player.track.value?.lyrics : undefined)))
const timed = computed(() => lines.value.some((line) => line.time !== undefined))

const area = ref<{ viewportEl: HTMLElement | null } | null>(null)
const current = ref(-1)
const following = ref(true)

/* A line lights a moment early: the eye should be there before the voice. */
const LEAD = 0.2
let timer: ReturnType<typeof setTimeout> | undefined
function look() {
  clearTimeout(timer)
  const time = (props.time ?? player.position()) + LEAD
  current.value = lineAt(lines.value, time)
  if (!own.value || player.status.value !== "playing") return
  const next = lines.value[current.value + 1]?.time
  if (next !== undefined) timer = setTimeout(look, Math.max(30, ((next - time) / player.rate.value) * 1000))
}

function scrollToCurrent(smooth = true) {
  const viewport = area.value?.viewportEl
  const line = viewport?.querySelector<HTMLElement>(`[data-line="${Math.max(0, current.value)}"]`)
  if (!viewport || !line) return
  const top = line.getBoundingClientRect().top - viewport.getBoundingClientRect().top + viewport.scrollTop - viewport.clientHeight * 0.32
  viewport.scrollTo({ top, behavior: smooth && !prefersReducedMotion(nodeWindow(viewport)) ? "smooth" : "instant" })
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
  look()
}
const letGo = () => void (timed.value && (following.value = false))
const lineScope = (line: LyricLine, index: number) => ({ line, index, current: index === current.value, far: index - current.value, go: () => go(line.time) })

/* One menu for all the lines, about the one that was pressed. */
const { copy } = useClipboard()
const pressed = ref(-1)
const point = (event: Event) => void (pressed.value = Number((event.target as Element).closest?.("[data-line]")?.getAttribute("data-line") ?? -1))
const items = useMenu("line", () => props.menu, () => {
  const line = lines.value[pressed.value]
  const say = (words: string) => void copy(words, { toast: text.value.copied, errorToast: text.value.copyFailed })
  return line ? lineItems({ text: text.value, copy: say }, line.text, lines.value.map((one) => one.text).join("\n"), line.time === undefined ? undefined : () => go(line.time)) : []
}, scope)
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"])

onMounted(() => {
  watch([lines, () => props.time, player.time, player.status], look, { immediate: true })
  watch(current, () => following.value && void nextTick(() => scrollToCurrent()))
  watch(lines, () => {
    following.value = true
    void nextTick(() => scrollToCurrent(false))
  })
  void nextTick(() => scrollToCurrent(false))
})
onBeforeUnmount(() => clearTimeout(timer))

const ui = useUi<LyricsPart>(
  "lyrics",
  () => ({
    root: "relative flex min-h-0 flex-col",
    lines: `flex flex-col items-start ${props.size === "lg" ? "gap-1 text-2xl leading-snug @max-md:text-xl" : "gap-0.5 text-base"} ${timed.value ? "pb-[45vh] font-semibold" : "py-4 text-base! font-normal"}`,
    line: "w-full rounded-control px-3 [text-align:match-parent] py-1.5 text-pretty outline-none transition-colors duration-(--duration-slow) ease-(--ease-emphasized) motion-reduce:transition-none",
    current: "text-ink",
    return: "absolute bottom-4 start-1/2 -translate-x-1/2 rtl:translate-x-1/2",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div :class="rootClass" v-bind="rest" data-lp-lyrics data-part="root" @keydown="SCROLL_KEYS.has($event.key) && letGo()">
    <slot v-if="!lines.length" name="empty" v-bind="scope">
    <LpEmptyState class="my-auto" :title="text.noLyrics">
      <template #media><span class="grid size-12 place-items-center rounded-pill bg-surface-soft text-muted"><PlayerGlyph name="lyrics" :size="22" /></span></template>
    </LpEmptyState>
    </slot>
    <LpScrollArea v-else ref="area" instant class="min-h-0 flex-1 @container" @wheel.passive="letGo" @touchmove.passive="letGo">
      <LpContextMenu :items="items" always no-hint>
      <div :class="ui.lines" data-part="lines" @contextmenu.capture="point" @pointerdown.capture="point">
        <template v-for="(line, index) in lines" :key="index">
          <button
            v-if="line.time !== undefined"
            type="button"
            dir="auto"
            :data-line="index"
            :class="[ui.line, 'cursor-pointer hover:bg-ink/[0.05] focus-visible:ring-2 focus-visible:ring-ring', index === current ? ui.current : 'text-muted']"
            :aria-current="index === current ? 'true' : undefined"
            data-part="line"
            @click="go(line.time)"
          ><slot name="line" v-bind="lineScope(line, index)">{{ line.text || "♪" }}</slot></button>
          <p v-else dir="auto" :data-line="index" :class="[ui.line, 'min-h-6 py-0.5 text-ink']" data-part="line"><slot name="line" v-bind="lineScope(line, index)">{{ line.text }}</slot></p>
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
