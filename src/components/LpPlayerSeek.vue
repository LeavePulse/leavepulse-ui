<script lang="ts">
export default { inheritAttrs: false }

/** The seek bar's parts, for its `ui` prop, `lpConfig({ ui: { playerSeek } })` and `[data-part]` CSS. */
export type PlayerSeekPart = "root" | "bar" | "rail" | "buffered" | "reach" | "progress" | "thumb" | "chapter" | "tooltip" | "time" | "live"
</script>

<script setup lang="ts">
/*
 * Where the music is, and the way to go elsewhere in it.
 *
 *   <LpPlayerSeek />                     the bar with a time at each end
 *   <LpPlayerSeek times="below" />       the times under it, for a big view
 *   <LpPlayerSeek variant="wave" />         the track's `levels` as bars instead of a line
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
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useLabels } from "../composables/useLpConfig"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useClipboard } from "../composables/useClipboard"
import { PLAYER_HOTKEYS } from "../composables/usePlayerHotkeys"
import LpContextMenu from "./LpContextMenu.vue"
import { clock, seekItems } from "./playerMenus"
import { useMenu, usePartScope, usePlace, type PlayerMenu, type PlayerSlot, type PlayerWheelAct } from "./playerParts"
import { PLAYER_LABELS, playerOf, type PlayerLabels } from "./playerProp"
import LpRollingText from "./LpRollingText.vue"
import SliderStrip, { STRIP } from "./SliderStrip.vue"
import SteadyText from "./SteadyText.vue"
import type { StripWheel } from "./strip"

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
    variant?: "bar" | "wave"
    /** The right-click menu: false for none, or a function that changes its items. */
    menu?: PlayerMenu
    /** The wheel: false leaves it to the page, a function takes the steps turned. */
    wheel?: PlayerWheelAct
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, bar (the strip that takes the pointer), rail, buffered, reach (the part up to the pointer), progress, chapter (a gap where one begins), thumb, tooltip, time (both clocks), live (the stream's mark). */
    ui?: UiOverrides<PlayerSeekPart>
  }>(),
  { times: "sides", variant: "bar", menu: undefined, wheel: undefined },
)
defineSlots<{
  /** In place of the line or the wave. `time` and `progress` follow the finger while `dragging`. */
  rail?: PlayerSlot
  /** In place of a stream's mark. */
  live?: PlayerSlot
}>()

const slots = useSlots()
const player = playerOf(props.player)
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)

const place = usePlace()
const { copy } = useClipboard()

const strip = ref<{ el: HTMLElement | null; valueAt: (clientX: number) => number } | null>(null)
const now = ref(player.time.value)
const holding = ref(false)
const total = player.duration
const ready = computed(() => total.value > 0)
/** The strip draws the thumb, and tells its place while a hand holds it. */
const held = ref<number | null>(null)
const shown = computed(() => held.value ?? Math.min(now.value, total.value || now.value))
const scope = usePartScope(player, {
  get time() {
    return shown.value
  },
  get dragging() {
    return holding.value
  },
})
/** The clocks tick over plainly and roll to where a jump went; under a finger they keep up with it. */
const roll = ref(0)
watch(shown, (at, was) => (roll.value = !holding.value && Math.abs(at - was) > 2 ? 240 : 0))
const levels = computed(() => (props.variant === "wave" ? player.track.value?.levels : undefined))
const stepMs = computed(() => {
  const all = levels.value
  const count = typeof all === "string" ? Math.floor((all.length * 3) / 4) - (all.endsWith("==") ? 2 : all.endsWith("=") ? 1 : 0) : (all?.length ?? 1)
  return (total.value * 1000) / Math.max(1, count)
})
const marks = computed(() => player.chapters.value.map((chapter) => ({ value: chapter.start, label: chapter.title })))

let timer: ReturnType<typeof setTimeout> | undefined
function follow() {
  clearTimeout(timer)
  now.value = player.position()
  if (player.status.value !== "playing") return
  const width = strip.value?.el?.clientWidth || 300
  const halfPixel = ready.value ? (total.value * 1000) / (width * 2) / player.rate.value : 1000
  const second = (1000 - ((now.value * 1000) % 1000)) / player.rate.value
  timer = setTimeout(follow, Math.max(33, Math.min(halfPixel, second)))
}
onMounted(() => watch([player.status, player.time, player.entry], follow, { immediate: true }))
onBeforeUnmount(() => clearTimeout(timer))

function go(seconds: number) {
  player.seek(seconds)
  now.value = player.position()
}
const wheel = computed<StripWheel>(() => {
  const act = props.wheel ?? place?.wheel.value.seek ?? true
  return typeof act === "function" ? (steps) => act(steps, scope) : act
})
/* The menu is about the place that was pressed; from the keyboard, about the one being played. */
const pressedAt = ref(0)
const items = useMenu("seek", () => props.menu, () => (ready.value ? seekItems({ player, text: text.value, keys: PLAYER_HOTKEYS, copy: (words) => void copy(words, { toast: text.value.copied, errorToast: text.value.copyFailed }) }, pressedAt.value) : []), scope)
const aim = (event: MouseEvent) => void (pressedAt.value = event.clientX || event.clientY ? strip.value!.valueAt(event.clientX) : now.value)

const ui = useUi<PlayerSeekPart>(
  "playerSeek",
  () => ({
    root: ["min-w-0", props.times === "below" ? "grid grid-cols-[1fr_auto] gap-x-3" : "flex items-center gap-2.5"].join(" "),
    bar: mergeClass(STRIP.root, "min-w-0 flex-1", levels.value || slots.rail ? "h-14" : "", props.times === "below" ? "col-span-2 any-pointer-coarse:-mb-2" : ""),
    rail: `${STRIP.track} ${player.status.value === "loading" ? "animate-pulse motion-reduce:animate-none" : ""}`,
    buffered: STRIP.buffered,
    reach: STRIP.reach,
    progress: STRIP.fill,
    chapter: STRIP.mark,
    thumb: STRIP.thumb,
    tooltip: STRIP.hint,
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
      <SteadyText v-if="times === 'sides'" :class="[ui.time, 'text-end']" :widest="widest" data-part="time" aria-hidden="true"><LpRollingText :value="clock(shown)" :stagger="1" :duration="roll" align="end" /></SteadyText>
      <!-- A finger held still is aiming, not asking for a menu. -->
      <LpContextMenu :items="items" :touch="false">
      <SliderStrip
        ref="strip"
        :class="ui.bar"
        data-part="bar"
        :aria-label="text.seek"
        :value="now"
        :max="total"
        :pace="player.rate.value"
        :disabled="!ready"
        commit-on-release
        :wheel="wheel"
        :buffered="player.buffered.value"
        :marks="marks"
        :format="clock"
        :describe="(at: number) => text.position.replace('{time}', clock(at)).replace('{total}', clock(total))"
        :ui="{ track: ui.rail, buffered: ui.buffered, reach: ui.reach, fill: ui.progress, mark: ui.chapter, thumb: ui.thumb, hint: ui.tooltip }"
        :names="{ track: 'rail', fill: 'progress', mark: 'chapter', hint: 'tooltip' }"
        @update="go"
        @hold="holding = $event"
        @held="held = $event"
        @contextmenu.capture="aim"
      >
        <template v-if="slots.rail || levels" #track="{ progress }">
          <slot v-if="slots.rail" name="rail" v-bind="scope" />
          <LpWaveform v-else class="pointer-events-none w-full" :levels="levels" :step-ms="stepMs" :duration="total" :progress="progress * total" :height="48" :interactive="false" :menu="false" aria-hidden="true" />
        </template>
      </SliderStrip>
      </LpContextMenu>
      <SteadyText v-if="times === 'below'" :class="[ui.time, 'justify-self-start']" :widest="widest" data-part="time" aria-hidden="true"><LpRollingText :value="clock(shown)" :stagger="1" :duration="roll" align="end" /></SteadyText>
      <SteadyText v-if="times !== 'none'" :class="ui.time" :widest="remaining ? `-${widest}` : widest" data-part="time" aria-hidden="true"><LpRollingText :value="total ? ending : '-:--'" :stagger="1" :duration="roll" align="end" /></SteadyText>
    </template>
  </div>
</template>
