<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The waveform's parts, for its `ui` prop, `lpConfig({ ui: { waveform } })` and `[data-part]` CSS. */
export type WaveformPart = "root" | "skeleton" | "bars" | "bar" | "hoverTime"

/** Wording of LpWaveform. `{time}` and `{total}` are clock times ("0:12"). */
export type WaveformLabels = { position: string; seek: string }
</script>

<script setup lang="ts">
/*
 * A sound as bars, as a voice message shows it: loud moments tall, silence a
 * flat line, the part played in colour and the rest muted. Several of them on
 * one timeline (a recording, one row per speaker) show who spoke when.
 *
 *   <LpWaveform :levels="track.levels" :step-ms="100" :offset="track.offset" :duration="track.duration"
 *               :timeline="recording.duration" v-model:progress="time" tone="brand" />
 *
 * - `levels`: one loudness byte (0–255) per `stepMs`, as a Uint8Array, an
 *   array or base64 (decodeLevels); `audioLevels()` makes them from a file in
 *   the browser. Bars fit the width: each bar is the LOUDEST of its steps, so
 *   a short word never averages away.
 * - Times are seconds. `offset` and `duration` place the track on a
 *   `timeline` shared by its rows (default: the track alone), so rows line up.
 * - `progress` (v-model) colours what is played. A press or drag seeks
 *   (`seek`, and the model); a slider to the keyboard: ← → 5 s, PageUp/Down
 *   30 s, Home/End; read out as "0:12 of 0:50". Hovering shows the time.
 * - `muted` dims the row; `loading` shows a skeleton; `interactive=false`
 *   draws it only.
 */
import { computed, ref } from "vue"
import { decodeLevels } from "../composables/audioLevels"
import { nodeWindow } from "../composables/realm"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { startPointerDrag } from "../composables/pointerDrag"
import { useResizeObserver } from "../composables/useResizeObserver"
import LpSkeleton from "./LpSkeleton.vue"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus } from "./menuItems"
import { formatTime } from "./timeSpan"
import { toneColor } from "./tone"

const props = withDefaults(
  defineProps<{
    levels?: Uint8Array | readonly number[] | string
    /** How many ms one level covers. */
    stepMs?: number
    /** The track's length, s (default: levels × step). */
    duration?: number
    /** Where the track starts on the shared timeline, s. */
    offset?: number
    /** The shared timeline's length, s (default: offset + duration). */
    timeline?: number
    tone?: string
    muted?: boolean
    loading?: boolean
    interactive?: boolean
    /** Bar width and the gap after it, px. */
    barWidth?: number
    barGap?: number
    /** Height, px. */
    height?: number
    labels?: Partial<WaveformLabels>
    /**
     * Classes per part: root, skeleton (the placeholder while loading), bars
     * (the svg), bar (each level), hoverTime (the time over the pointer,
     * `data-part="hover-time"`).
     */
    ui?: UiOverrides<WaveformPart>
    /** The audio's address, for the right-click menu's Download and Copy link. */
    src?: string
    /** Whether the audio is playing (v-model:playing): the right-click menu then offers Play or Pause. */
    playing?: boolean
    /**
     * The right-click menu (also Shift+F10 / the menu key): Play or Pause with
     * `v-model:playing`, Download and Copy link with `src`. False leaves the
     * browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the waveform's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { stepMs: 100, offset: 0, tone: "brand", muted: false, loading: false, interactive: true, barWidth: 3, barGap: 2, height: 32, playing: undefined, menu: true },
)
const progress = defineModel<number>("progress", { default: 0 })
const emit = defineEmits<{ (e: "seek", seconds: number): void; (e: "update:playing", playing: boolean): void }>()

/* Loaded on the first right-click; a waveform with nothing to offer keeps the browser's menu. */
const trackMenu = useMenuHost(
  () => props.playing !== undefined || !!props.src || !!props.menuItems?.length,
  (items) => {
    const l = items.labels.value
    const src = props.src
    return joinMenus(
      props.playing === undefined
        ? []
        : [
            props.playing
              ? { label: l.pause, icon: "lucide:pause", onSelect: () => emit("update:playing", false) }
              : { label: l.play, icon: "lucide:play", onSelect: () => emit("update:playing", true) },
          ],
      src ? [items.downloadItem(src), { label: l.copyLink, icon: "lucide:link", onSelect: () => items.copyText(new URL(src, document.baseURI).href) }] : [],
      props.menuItems,
    )
  },
  { enabled: () => props.menu && !props.loading },
)
const labels = useLabels<WaveformLabels>("waveform", { position: "{time} of {total}", seek: "Position" }, () => props.labels)

const bytes = computed<ArrayLike<number>>(() => (typeof props.levels === "string" ? decodeLevels(props.levels) : (props.levels ?? [])))
const trackLength = computed(() => props.duration ?? (bytes.value.length * props.stepMs) / 1000)
const total = computed(() => Math.max(props.timeline ?? props.offset + trackLength.value, 0.001))

const root = ref<HTMLElement | null>(null)
const width = ref(0)
useResizeObserver(root, (_, el) => (width.value = (el as HTMLElement).clientWidth), { immediate: true })

/* One bar per slot of the width; each the loudest level in its slice of the timeline, 0 outside the track. */
const bars = computed(() => {
  const pitch = props.barWidth + props.barGap
  const count = Math.max(0, Math.floor((width.value + props.barGap) / pitch))
  const data = bytes.value
  const stepS = props.stepMs / 1000
  const out: { level: number; at: number; inTrack: boolean }[] = []
  for (let b = 0; b < count; b++) {
    const from = (b / count) * total.value
    const to = ((b + 1) / count) * total.value
    const a = Math.max(from, props.offset)
    const z = Math.min(to, props.offset + trackLength.value)
    if (z <= a) {
      out.push({ level: 0, at: from, inTrack: false })
      continue
    }
    const i0 = Math.floor((a - props.offset) / stepS)
    const i1 = Math.max(i0 + 1, Math.ceil((z - props.offset) / stepS))
    let peak = 0
    for (let i = i0; i < i1 && i < data.length; i++) if (data[i]! > peak) peak = data[i]!
    out.push({ level: peak, at: from, inTrack: true })
  }
  return out
})
const color = computed(() => toneColor(props.tone))

/* Seeking: a press, a drag, the keys. */
const clock = (s: number) => formatTime(Math.max(0, Math.round(s)) * 1000, "clock")
const valueText = computed(() => labels.value.position.replace("{time}", clock(progress.value)).replace("{total}", clock(total.value)))
function seekTo(seconds: number) {
  const s = Math.min(total.value, Math.max(0, seconds))
  progress.value = s
  emit("seek", s)
}
function secondsAt(clientX: number) {
  const box = root.value!.getBoundingClientRect()
  const rtl = getDirection() === "rtl"
  const f = (clientX - box.left) / (box.width || 1)
  return (rtl ? 1 - f : f) * total.value
}
const getDirection = () => (root.value ? nodeWindow(root.value).getComputedStyle(root.value).direction : "ltr")
function onPointerdown(event: PointerEvent) {
  if (!props.interactive || props.loading || event.button !== 0) return
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  seekTo(secondsAt(event.clientX))
  startPointerDrag(event, { move: (e) => seekTo(secondsAt(e.clientX)), end: () => {} })
}
function onKeydown(event: KeyboardEvent) {
  if (!props.interactive) return
  const rtl = getDirection() === "rtl"
  const step: Record<string, number> = {
    ArrowRight: rtl ? -5 : 5,
    ArrowLeft: rtl ? 5 : -5,
    ArrowUp: 5,
    ArrowDown: -5,
    PageUp: 30,
    PageDown: -30,
  }
  if (event.key in step) seekTo(progress.value + step[event.key]!)
  else if (event.key === "Home") seekTo(0)
  else if (event.key === "End") seekTo(total.value)
  else return
  event.preventDefault()
}

/* The time under the pointer, shown while hovering. */
const hoverX = ref<number | null>(null)
function onPointermove(event: PointerEvent) {
  if (!props.interactive || event.pointerType === "touch") return
  const box = root.value!.getBoundingClientRect()
  hoverX.value = Math.min(box.width, Math.max(0, event.clientX - box.left))
}
const hoverTime = computed(() => (hoverX.value === null || !root.value ? "" : clock((hoverX.value / (root.value.clientWidth || 1)) * total.value)))

const ui = useUi<WaveformPart>(
  "waveform",
  () => ({
    root: "relative block w-full touch-none select-none outline-none rounded-inner focus-visible:ring-2 focus-visible:ring-ring",
    skeleton: "absolute inset-0",
    bars: "absolute inset-0 size-full overflow-visible rtl:-scale-x-100",
    bar: "transition-[fill] duration-[var(--duration-fast)]",
    hoverTime:
      "pointer-events-none absolute -top-6 -translate-x-1/2 rounded-inner bg-surface-raised px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-ink shadow-sm ring-1 ring-line",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div
    ref="root"
    v-bind="rest"
    :class="[rootClass, interactive && !loading ? 'cursor-pointer' : '', muted ? 'opacity-45' : '']"
    :style="{ height: `${height}px` }"
    :role="interactive ? 'slider' : 'img'"
    :tabindex="interactive && !loading ? 0 : undefined"
    :aria-label="($attrs['aria-label'] as string | undefined) ?? labels.seek"
    :aria-valuemin="interactive ? 0 : undefined"
    :aria-valuemax="interactive ? Math.round(total) : undefined"
    :aria-valuenow="interactive ? Math.round(progress) : undefined"
    :aria-valuetext="valueText"
    :aria-busy="loading ? 'true' : undefined"
    data-lp-waveform
    data-part="root"
    :data-muted="muted ? '' : undefined"
    @pointerdown="onPointerdown"
    @pointermove="onPointermove"
    @pointerleave="hoverX = null"
    @keydown="onKeydown"
    @contextmenu="trackMenu.onContextMenu"
  >
    <LazyMenu v-if="trackMenu.wanted.value" v-bind="trackMenu.props" />
    <LpSkeleton v-if="loading" immediate :class="ui.skeleton" rounded="control" data-part="skeleton" />
    <svg v-else :class="ui.bars" aria-hidden="true" data-part="bars">
      <template v-for="(bar, i) in bars" :key="i">
        <!-- Near silence is a flat line; sound a rounded bar from the middle. -->
        <rect
          v-if="bar.inTrack"
          :x="i * (barWidth + barGap)"
          :y="bar.level < 8 ? height / 2 - 0.5 : (height - Math.max(2, (bar.level / 255) * height)) / 2"
          :width="barWidth"
          :height="bar.level < 8 ? 1 : Math.max(2, (bar.level / 255) * height)"
          :rx="bar.level < 8 ? 0 : barWidth / 2"
          :fill="bar.at < progress ? color : 'currentColor'"
          :class="[ui.bar, bar.at < progress ? '' : 'text-ink/25']"
          data-part="bar"
        />
      </template>
    </svg>
    <span
      v-if="hoverTime && !loading"
      :class="ui.hoverTime"
      :style="{ left: `${hoverX}px` }"
      aria-hidden="true"
      data-part="hover-time"
    >{{ hoverTime }}</span>
  </div>
</template>
