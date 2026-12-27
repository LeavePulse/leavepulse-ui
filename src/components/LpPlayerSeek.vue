<script lang="ts">
export default { inheritAttrs: false }

/** The seek bar's parts, for its `ui` prop, `lpConfig({ ui: { playerSeek } })` and `[data-part]` CSS. */
export type PlayerSeekPart = "root" | "bar" | "rail" | "buffered" | "progress" | "thumb" | "chapter" | "tooltip" | "time" | "live"
</script>

<script setup lang="ts">
/*
 * Where the music is, and the way to go elsewhere in it.
 *
 *   <LpPlayerSeek />                     the bar with a time at each end
 *   <LpPlayerSeek times="below" />       the times under it, for a big view
 *   <LpPlayerSeek look="wave" />         the track's `levels` as bars instead of a line
 *
 * - A drag only moves the thumb; the sound jumps once, at the release, so
 *   scrubbing does not stutter through the track.
 * - The keyboard: arrows 5 seconds, Page Up and Page Down 30, Home and End.
 *   A sideways swipe moves it with the fingers and Shift with the wheel by
 *   the same 5 seconds; a plain wheel only while the bar has the focus.
 * - A right click goes to the place under the pointer or copies its time.
 * - A track with `chapters` has a gap where each begins, and the time over
 *   the pointer names the chapter.
 * - The `rail` slot draws something else entirely; dragging, keys and the
 *   screen reader's slider stay.
 * - A stream has no place to go to: the bar gives way to a "Live" mark.
 * - It redraws only when the thumb would move by half a pixel or the clock by
 *   a second, not sixty times a second: a music player runs for hours.
 */
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, useSlots, watch } from "vue"
import { clamp } from "../composables/clamp"
import { startPointerDrag } from "../composables/pointerDrag"
import { nodeWindow } from "../composables/realm"
import { chapterAt } from "../composables/playerQueue"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useClipboard } from "../composables/useClipboard"
import { PLAYER_HOTKEYS } from "../composables/usePlayerHotkeys"
import { useWheelValue } from "../composables/useWheelValue"
import LpContextMenu from "./LpContextMenu.vue"
import { clock, seekItems } from "./playerMenus"
import { useMenu, usePartScope, usePlace, type PlayerMenu, type PlayerSlot, type PlayerWheelAct } from "./playerParts"
import { PLAYER_LABELS, playerOf, type PlayerLabels } from "./playerProp"
import SteadyText from "./SteadyText.vue"
import { FADE } from "./videoMotion"

const LpWaveform = defineAsyncComponent(() => import("./LpWaveform.vue"))

const props = withDefaults(
  defineProps<{
    /** The player to show; the app's own by default. */
    player?: AudioPlayer
    /** Where the elapsed and full times stand: beside the bar, under it, or nowhere. */
    times?: "sides" | "below" | "none"
    /** The end time counts down what is left instead of showing the length. */
    remaining?: boolean
    /** A line, or the track's `levels` as bars (a line until a track has them). */
    look?: "bar" | "wave"
    /** The right-click menu: false for none, or a function that changes its items. */
    menu?: PlayerMenu
    /** The wheel: false leaves it to the page, a function takes the steps turned. */
    wheel?: PlayerWheelAct
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, bar (the strip that takes the pointer), rail, buffered, progress, chapter (a gap where one begins), thumb, tooltip, time (both clocks), live (the stream's mark). */
    ui?: UiOverrides<PlayerSeekPart>
  }>(),
  { times: "sides", look: "bar", menu: undefined, wheel: undefined },
)
defineSlots<{
  /** In place of the line or the wave. `time` and `share` follow the finger while `dragging`. */
  rail?: PlayerSlot
  /** In place of a stream's mark. */
  live?: PlayerSlot
}>()

const slots = useSlots()
const player = playerOf(props.player)
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)

const place = usePlace()
const { copy } = useClipboard()

const STEP = 5
const PAGE = 30

const barEl = ref<HTMLElement | null>(null)
const now = ref(player.time.value)
/** Where a drag holds the thumb, in seconds. */
const held = ref<number | null>(null)
/** Seconds under the pointer. */
const hover = ref<number | null>(null)
const total = player.duration
const ready = computed(() => total.value > 0)
const shown = computed(() => held.value ?? Math.min(now.value, total.value || now.value))
const scope = usePartScope(player, {
  get time() {
    return shown.value
  },
  get dragging() {
    return held.value !== null
  },
})
const share = (seconds: number) => `${ready.value ? clamp(seconds / total.value, 0, 1) * 100 : 0}%`
const levels = computed(() => (props.look === "wave" ? player.track.value?.levels : undefined))
const stepMs = computed(() => {
  const all = levels.value
  const count = typeof all === "string" ? Math.floor((all.length * 3) / 4) - (all.endsWith("==") ? 2 : all.endsWith("=") ? 1 : 0) : (all?.length ?? 1)
  return (total.value * 1000) / Math.max(1, count)
})
const marks = computed(() => (ready.value ? player.chapters.value.filter((chapter) => chapter.start > 0 && chapter.start < total.value) : []))
const tipChapter = computed(() => (hover.value === null ? "" : (player.chapters.value[chapterAt(player.chapters.value, hover.value)]?.title ?? "")))

let timer: ReturnType<typeof setTimeout> | undefined
function follow() {
  clearTimeout(timer)
  now.value = player.position()
  if (player.status.value !== "playing") return
  const width = barEl.value?.clientWidth || 300
  const halfPixel = ready.value ? (total.value * 1000) / (width * 2) / player.rate.value : 1000
  const second = (1000 - ((now.value * 1000) % 1000)) / player.rate.value
  timer = setTimeout(follow, Math.max(33, Math.min(halfPixel, second)))
}
onMounted(() => watch([player.status, player.time, player.entry], follow, { immediate: true }))
onBeforeUnmount(() => clearTimeout(timer))

/** A pointer holds the thumb, not the wheel. */
let pressed = false
function secondsAt(event: MouseEvent): number {
  const box = barEl.value!.getBoundingClientRect()
  const part = clamp((event.clientX - box.left) / (box.width || 1), 0, 1)
  return (isRtl() ? 1 - part : part) * total.value
}
const isRtl = () => !!barEl.value && nodeWindow(barEl.value).getComputedStyle(barEl.value).direction === "rtl"

function onDown(event: PointerEvent) {
  if (!ready.value || event.button !== 0) return
  pressed = true
  held.value = hover.value = secondsAt(event)
  startPointerDrag(event, {
    move: (e) => (held.value = hover.value = secondsAt(e)),
    end: () => {
      pressed = false
      if (held.value !== null) go(held.value)
      held.value = null
      if (event.pointerType !== "mouse") hover.value = null
    },
  })
}
function go(seconds: number) {
  player.seek(seconds)
  now.value = player.position()
}
function onKeydown(event: KeyboardEvent) {
  if (!ready.value || event.altKey || event.ctrlKey || event.metaKey) return
  const side = isRtl() ? -1 : 1
  const to: Record<string, number> = {
    ArrowRight: now.value + STEP * side,
    ArrowLeft: now.value - STEP * side,
    ArrowUp: now.value + STEP,
    ArrowDown: now.value - STEP,
    PageUp: now.value + PAGE,
    PageDown: now.value - PAGE,
    Home: 0,
    End: total.value,
  }
  if (!(event.key in to)) return
  event.preventDefault()
  go(clamp(to[event.key]!, 0, total.value))
}
const onWheel = useWheelValue({
  enabled: () => ready.value && !pressed && wheelAct() !== false,
  page: () => barEl.value?.clientWidth ?? 0,
  notchNeedsFocus: true,
  notch: (direction) => turn(direction),
  pixels(delta, axis) {
    const act = wheelAct()
    // A mouse notch with Shift, not fingers.
    if (typeof act === "function" || (axis === "x" && Math.abs(delta) >= 40)) return turn(delta > 0 ? 1 : -1)
    const from = held.value ?? now.value
    const to = clamp(from + (delta / (barEl.value?.clientWidth || 300)) * total.value * (axis === "x" && isRtl() ? -1 : 1), 0, total.value)
    if (to === from) return false
    held.value = to
    return true
  },
  rest() {
    if (pressed || held.value === null) return
    go(held.value)
    held.value = null
  },
})
const wheelAct = () => props.wheel ?? place?.wheel.value.seek ?? true
function turn(direction: 1 | -1): boolean {
  const act = wheelAct()
  if (typeof act === "function") {
    act(direction, scope)
    return true
  }
  const to = clamp(now.value + direction * STEP, 0, total.value)
  if (to === now.value) return false
  go(to)
  return true
}
/* The menu is about the place that was pressed; from the keyboard, about the one being played. */
const pressedAt = ref(0)
const items = useMenu("seek", () => props.menu, () => (ready.value ? seekItems({ player, text: text.value, keys: PLAYER_HOTKEYS, copy: (words) => void copy(words, { toast: text.value.copied, errorToast: text.value.copyFailed }) }, pressedAt.value) : []), scope)
const aim = (event: MouseEvent) => void (pressedAt.value = event.clientX || event.clientY ? secondsAt(event) : now.value)

const ui = useUi<PlayerSeekPart>(
  "playerSeek",
  () => ({
    root: ["min-w-0", props.times === "below" ? "grid grid-cols-[1fr_auto] gap-x-3" : "flex items-center gap-2.5"].join(" "),
    bar: [
      "group/seek relative flex min-w-0 flex-1 touch-none items-center rounded-control outline-none any-pointer-coarse:min-h-11",
      levels.value || slots.rail ? "h-14" : "h-5",
      props.times === "below" ? "col-span-2 any-pointer-coarse:-mb-2" : "",
      ready.value ? "cursor-pointer" : "",
    ].join(" "),
    rail: "relative h-1 w-full overflow-hidden rounded-pill bg-ink/15 transition-[height] duration-(--duration-fast) ease-(--ease-emphasized) group-hover/seek:h-1.5 group-focus-visible/seek:h-1.5 any-pointer-coarse:h-1.5 motion-reduce:transition-none",
    buffered: "absolute inset-y-0 start-0 bg-ink/10 transition-[width] duration-(--duration-medium) motion-reduce:transition-none",
    progress: "absolute inset-y-0 start-0 rounded-pill bg-brand",
    chapter: "absolute inset-y-0 w-0.5 -translate-x-1/2 bg-surface-raised rtl:translate-x-1/2",
    thumb: "pointer-events-none absolute top-1/2 size-3 -translate-1/2 scale-0 rounded-full bg-brand transition-transform duration-(--duration-fast) ease-(--ease-emphasized) group-hover/seek:scale-100 group-focus-visible/seek:scale-100 group-focus-visible/seek:ring-4 group-focus-visible/seek:ring-ring any-pointer-coarse:scale-100 rtl:translate-x-1/2 motion-reduce:transition-none",
    tooltip: "pointer-events-none absolute bottom-full -mb-0.5 -translate-x-1/2 rounded-control border border-line bg-surface-raised px-1.5 py-0.5 text-xs font-medium tabular-nums text-ink shadow-panel rtl:translate-x-1/2 max-w-56 truncate",
    time: "text-xs tabular-nums text-muted",
    live: "inline-flex items-center gap-1.5 text-xs font-medium text-ink",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
const widest = computed(() => clock(total.value).replace(/\d/g, "0"))
const ending = computed(() => (props.remaining ? `-${clock(Math.max(0, total.value - Math.floor(shown.value)))}` : clock(total.value)))
</script>

<template>
  <div :class="rootClass" v-bind="rest" data-lp-player-seek data-part="root">
    <span v-if="player.live.value" :class="ui.live" data-part="live">
      <slot name="live" v-bind="scope"><span class="size-1.5 rounded-full bg-danger" aria-hidden="true" />{{ text.live }}</slot>
      <span :class="[ui.time, 'ms-1 font-normal']">{{ clock(now) }}</span>
    </span>
    <template v-else>
      <SteadyText v-if="times === 'sides'" :class="[ui.time, 'text-end']" :text="clock(shown)" :widest="widest" data-part="time" aria-hidden="true" />
      <!-- A finger held still is aiming, not asking for a menu. -->
      <LpContextMenu :items="items" :touch="false">
      <div
        ref="barEl"
        :class="ui.bar"
        data-part="bar"
        role="slider"
        :tabindex="ready ? 0 : -1"
        :aria-label="text.seek"
        aria-valuemin="0"
        :aria-valuemax="Math.round(total)"
        :aria-valuenow="Math.floor(shown)"
        :aria-valuetext="text.position.replace('{time}', clock(shown)).replace('{total}', clock(total))"
        :aria-disabled="!ready || undefined"
        @pointerdown="onDown"
        @pointermove="ready && $event.pointerType === 'mouse' && held === null && (hover = secondsAt($event))"
        @pointerleave="held === null && (hover = null)"
        @keydown="onKeydown"
        @wheel="onWheel"
        @contextmenu.capture="aim"
      >
        <slot v-if="slots.rail" name="rail" v-bind="scope" />
        <LpWaveform v-else-if="levels" class="pointer-events-none w-full" :levels="levels" :step-ms="stepMs" :duration="total" :progress="shown" :height="48" :interactive="false" :menu="false" aria-hidden="true" />
        <div v-else :class="[ui.rail, player.status.value === 'loading' ? 'animate-pulse motion-reduce:animate-none' : '']" data-part="rail">
          <span :class="ui.buffered" data-part="buffered" :style="{ width: share(player.buffered.value) }" />
          <span :class="ui.progress" data-part="progress" :style="{ width: share(shown) }" />
          <span v-for="mark in marks" :key="mark.start" :class="ui.chapter" data-part="chapter" :style="{ insetInlineStart: share(mark.start) }" />
        </div>
        <span v-if="ready && !levels && !slots.rail" :class="[ui.thumb, held !== null ? 'scale-100' : '']" data-part="thumb" :style="{ insetInlineStart: share(shown) }" />
        <Transition v-bind="FADE">
          <span v-if="hover !== null && ready" :class="ui.tooltip" data-part="tooltip" :style="{ insetInlineStart: `clamp(18px, ${share(hover)}, calc(100% - 18px))` }">{{ clock(hover) }}<template v-if="tipChapter"> {{ tipChapter }}</template></span>
        </Transition>
      </div>
      </LpContextMenu>
      <SteadyText v-if="times === 'below'" :class="[ui.time, 'justify-self-start']" :text="clock(shown)" :widest="widest" data-part="time" aria-hidden="true" />
      <SteadyText v-if="times !== 'none'" :class="ui.time" :text="total ? ending : '-:--'" :widest="remaining ? `-${widest}` : widest" data-part="time" aria-hidden="true" />
    </template>
  </div>
</template>
