<script lang="ts">
export default { inheritAttrs: false }

/** The seek bar's parts, for its `ui` prop, `lpConfig({ ui: { playerSeek } })` and `[data-part]` CSS. */
export type PlayerSeekPart = "root" | "bar" | "rail" | "buffered" | "progress" | "thumb" | "tooltip" | "time" | "live"
</script>

<script setup lang="ts">
/*
 * Where the music is, and the way to go elsewhere in it.
 *
 *   <LpPlayerSeek />                     the bar with a time at each end
 *   <LpPlayerSeek times="below" />       the times under it, for a big view
 *
 * - A drag only moves the thumb; the sound jumps once, at the release, so
 *   scrubbing does not stutter through the track.
 * - The keyboard: arrows 5 seconds, Page Up and Page Down 30, Home and End.
 *   The wheel over the bar steps the same 5 seconds.
 * - A stream has no place to go to: the bar gives way to a "Live" mark.
 * - It redraws only when the thumb would move by half a pixel or the clock by
 *   a second, not sixty times a second: a music player runs for hours.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { clamp } from "../composables/clamp"
import { startPointerDrag } from "../composables/pointerDrag"
import { nodeWindow } from "../composables/realm"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useWheelValue } from "../composables/useWheelValue"
import { PLAYER_LABELS, playerOf, type PlayerLabels } from "./playerProp"
import SteadyText from "./SteadyText.vue"
import { formatTime } from "./timeSpan"
import { FADE } from "./videoMotion"

const props = withDefaults(
  defineProps<{
    /** The player to show; the app's own by default. */
    player?: AudioPlayer
    /** Where the elapsed and full times stand: beside the bar, under it, or nowhere. */
    times?: "sides" | "below" | "none"
    /** The end time counts down what is left instead of showing the length. */
    remaining?: boolean
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, bar (the strip that takes the pointer), rail, buffered, progress, thumb, tooltip, time (both clocks), live (the stream's mark). */
    ui?: UiOverrides<PlayerSeekPart>
  }>(),
  { times: "sides" },
)

const player = playerOf(props.player)
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)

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
const share = (seconds: number) => `${ready.value ? clamp(seconds / total.value, 0, 1) * 100 : 0}%`
const clock = (seconds: number) => formatTime(Math.floor(seconds) * 1000, "clock")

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

function secondsAt(event: PointerEvent): number {
  const box = barEl.value!.getBoundingClientRect()
  const part = clamp((event.clientX - box.left) / (box.width || 1), 0, 1)
  return (isRtl() ? 1 - part : part) * total.value
}
const isRtl = () => !!barEl.value && nodeWindow(barEl.value).getComputedStyle(barEl.value).direction === "rtl"

function onDown(event: PointerEvent) {
  if (!ready.value || event.button !== 0) return
  held.value = hover.value = secondsAt(event)
  startPointerDrag(event, {
    move: (e) => (held.value = hover.value = secondsAt(e)),
    end: () => {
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
  enabled: () => ready.value && held.value === null,
  page: () => barEl.value?.clientWidth ?? 0,
  notch(direction) {
    go(clamp(now.value + direction * STEP, 0, total.value))
    return true
  },
})

const ui = useUi<PlayerSeekPart>(
  "playerSeek",
  () => ({
    root: ["min-w-0", props.times === "below" ? "grid grid-cols-[1fr_auto] gap-x-3" : "flex items-center gap-2.5"].join(" "),
    bar: [
      "group/seek relative flex h-5 min-w-0 flex-1 touch-none items-center rounded-control outline-none pointer-coarse:h-11",
      props.times === "below" ? "col-span-2 pointer-coarse:-mb-2" : "",
      ready.value ? "cursor-pointer" : "",
    ].join(" "),
    rail: "relative h-1 w-full overflow-hidden rounded-pill bg-ink/15 transition-[height] duration-(--duration-fast) ease-(--ease-emphasized) group-hover/seek:h-1.5 group-focus-visible/seek:h-1.5 pointer-coarse:h-1.5 motion-reduce:transition-none",
    buffered: "absolute inset-y-0 start-0 bg-ink/10 transition-[width] duration-(--duration-medium) motion-reduce:transition-none",
    progress: "absolute inset-y-0 start-0 rounded-pill bg-brand",
    thumb: "pointer-events-none absolute top-1/2 size-3 -translate-1/2 scale-0 rounded-full bg-brand transition-transform duration-(--duration-fast) ease-(--ease-emphasized) group-hover/seek:scale-100 group-focus-visible/seek:scale-100 group-focus-visible/seek:ring-4 group-focus-visible/seek:ring-ring pointer-coarse:scale-100 rtl:translate-x-1/2 motion-reduce:transition-none",
    tooltip: "pointer-events-none absolute bottom-full -mb-0.5 -translate-x-1/2 rounded-control border border-line bg-surface-raised px-1.5 py-0.5 text-xs font-medium tabular-nums text-ink shadow-panel rtl:translate-x-1/2",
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
      <span class="size-1.5 rounded-full bg-danger" aria-hidden="true" />{{ text.live }}
      <span :class="[ui.time, 'ms-1 font-normal']">{{ clock(now) }}</span>
    </span>
    <template v-else>
      <SteadyText v-if="times === 'sides'" :class="[ui.time, 'text-end']" :text="clock(shown)" :widest="widest" data-part="time" aria-hidden="true" />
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
      >
        <div :class="[ui.rail, player.status.value === 'loading' ? 'animate-pulse motion-reduce:animate-none' : '']" data-part="rail">
          <span :class="ui.buffered" data-part="buffered" :style="{ width: share(player.buffered.value) }" />
          <span :class="ui.progress" data-part="progress" :style="{ width: share(shown) }" />
        </div>
        <span v-if="ready" :class="[ui.thumb, held !== null ? 'scale-100' : '']" data-part="thumb" :style="{ insetInlineStart: share(shown) }" />
        <Transition v-bind="FADE">
          <span v-if="hover !== null && ready" :class="ui.tooltip" data-part="tooltip" :style="{ insetInlineStart: `clamp(18px, ${share(hover)}, calc(100% - 18px))` }">{{ clock(hover) }}</span>
        </Transition>
      </div>
      <SteadyText v-if="times === 'below'" :class="[ui.time, 'justify-self-start']" :text="clock(shown)" :widest="widest" data-part="time" aria-hidden="true" />
      <SteadyText v-if="times !== 'none'" :class="ui.time" :text="total ? ending : '-:--'" :widest="remaining ? `-${widest}` : widest" data-part="time" aria-hidden="true" />
    </template>
  </div>
</template>
