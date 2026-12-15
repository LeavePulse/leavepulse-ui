<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpTimeScrubber. */
export type TimeScrubberLabels = {
  /** The ruler's name for a screen reader. */
  name: string
  /** The right-click menu. */
  now: string
  roundHour: string
  hourEarlier: string
  hourLater: string
}

/** The time scrubber's parts, for its `ui` prop, `lpConfig({ ui: { timeScrubber } })` and `[data-part]` CSS. */
export type TimeScrubberPart = "root" | "readout" | "ruler" | "tick" | "tickLabel" | "mark"
</script>

<script setup lang="ts">
/*
 * A time of day picked by scrubbing a ruler: the time reads off a fixed mark
 * in the middle, and the ruler slides under it. A sibling of LpTimeField for a
 * place with room for a gesture (a reminder sheet, a schedule row); the model
 * is the same "HH:mm" string, read and written by the same helpers.
 *
 *   <LpTimeScrubber v-model="at" />
 *   <LpTimeScrubber v-model="at" :step="5" :hour-cycle="12" locale="en-US" />
 *
 * - The ruler moves 2px per minute (`pxPerMinute`). Ticks every five minutes
 *   stand tall and dark at the mark and fall off in height and ink toward
 *   the edges; the hours carry their numbers.
 * - Drag it and the time follows the hand. On release the landing is decided
 *   at once: the distance a coast at the release speed would cover, rounded
 *   to `step` (5/15/30 min) and capped at `maxCoast` minutes. Then ONE
 *   near-critical spring carries the ruler there, starting with half the
 *   hand's speed, so the throw and the settle are one motion. The model takes
 *   the landing the moment the hand lets go.
 * - A tap on the ruler brings the time under it to the mark.
 * - The wheel: a mouse notch is one step; a sideways swipe (or Shift + wheel)
 *   drags the ruler and settles on the step; at either end the page scrolls.
 * - Each step that passes the mark ticks (sound `tick`), each hour a firmer
 *   `tap`; nothing sounds at mount or while sound is off.
 * - The readout's digits roll like an odometer (LpNumberFlow, 260ms): under a
 *   quick scrub a pop would fade the old digit out before the new one is in,
 *   and the time would blink; wheels always show a digit.
 * - Keyboard: a slider. Arrows step, PageUp/PageDown an hour, Home/End the
 *   first and last time; aria-valuetext is the time as the readout says it.
 * - Right-click (or Shift+F10): now, round to the hour, an hour either way.
 * - The ruler reads left to right in every writing direction, as a clock
 *   face does: later is always to the right.
 * - Reduced motion: every move lands at once.
 */
import { useTimeConfig } from "../composables/useTimeConfig"
import { useLocale } from "../composables/useLocale"
import { computed, ref, watch } from "vue"
import { useResizeObserver } from "../composables/useResizeObserver"
import { useSpring } from "../composables/useSpring"
import { clamp } from "../composables/clamp"
import { useGesture } from "../composables/useGesture"
import { momentumDistance } from "../composables/gesture"
import { useWheelValue } from "../composables/useWheelValue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { nodeWindow } from "../composables/useView"
import { forwardContextMenu } from "../composables/menuRoot"
import { useSound } from "../sound/useSound"
import LpCollapse from "./LpCollapse.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpNumberFlow from "./LpNumberFlow.vue"
import { displayTimeOfDay, formatTimeOfDay, MINUTES_PER_DAY, parseTimeOfDay } from "./timeOfDay"

const props = withDefaults(
  defineProps<{
    /** Selected time "HH:mm" (v-model). Empty starts at `min`. */
    modelValue?: string
    /** Minutes a landing snaps to: 5, 15 or 30. Arrow keys move by it. */
    step?: 5 | 15 | 30
    /** Earliest time, "HH:mm". */
    min?: string
    /** Latest time, "HH:mm". */
    max?: string
    /** How far a throw may coast past the release, in minutes, 30..720. */
    maxCoast?: number
    /** Ruler scale, px per minute, 1..6. */
    pxPerMinute?: number
    /** 24 or 12-hour clock for the readout, independent of the browser locale. Defaults to lpConfig's `time.hourCycle`, else 24. */
    hourCycle?: 12 | 24
    /** Locale for the AM/PM marker in 12-hour mode. */
    locale?: string
    disabled?: boolean
    /** Hide the big readout above the ruler (the app shows the time itself). */
    hideReadout?: boolean
    labels?: Partial<TimeScrubberLabels>
    /**
     * Class overrides per part: root, readout (the big time above), ruler (the strip
     * that is dragged), tick (one line on it), tickLabel (an hour's name over its
     * tick), mark (the fixed line the time reads off).
     */
    ui?: UiOverrides<TimeScrubberPart>
  }>(),
  { ui: undefined, step: 15, min: "00:00", max: "23:59", maxCoast: 180, pxPerMinute: 2, hourCycle: undefined, disabled: false, hideReadout: false },
)

const emit = defineEmits<{ (e: "update:modelValue", value: string): void }>()

const labels = useLabels<TimeScrubberLabels>(
  "timeScrubber",
  { name: "Time", now: "Now", roundHour: "Round to the hour", hourEarlier: "An hour earlier", hourLater: "An hour later" },
  () => props.labels,
)

const lo = computed(() => parseTimeOfDay(props.min) ?? 0)
const hi = computed(() => Math.max(lo.value, parseTimeOfDay(props.max) ?? MINUTES_PER_DAY - 1))
const fit = (m: number) => clamp(m, lo.value, hi.value)
/* A landing: on the step grid, inside min..max (the last step that still fits). */
function snap(m: number) {
  const s = props.step
  let at = Math.round(m / s) * s
  if (at > hi.value) at = Math.floor(hi.value / s) * s
  if (at < lo.value) at = Math.ceil(lo.value / s) * s
  return fit(at)
}

const modelMinutes = () => fit(parseTimeOfDay(props.modelValue) ?? lo.value)

const root = ref<HTMLElement | null>(null)
const width = ref(0)
useResizeObserver(root, (_, el) => (width.value = (el as HTMLElement).clientWidth), { immediate: true })
const view = () => (root.value ? nodeWindow(root.value) : undefined)

/*
 * Where the ruler stands = `base` (the landing, or the hand's place while
 * dragging) + a spring offset that runs down to 0. Springing the offset
 * rather than the time itself keeps the settle exact: the spring's rest test
 * scales with its target, and a target of 1300 minutes stopped it a pixel early.
 * Near-critical (ratio ≈ 0.92): one soft arrival, no ring.
 */
const base = ref(modelMinutes())
const off = useSpring(0, { stiffness: 170, damping: 24 }, view)
const position = computed(() => base.value + off.value.value)

/** Carry the ruler to `landing` from where it stands, optionally with a speed (minutes/s). */
function glideTo(landing: number, velocity?: number) {
  const from = position.value
  base.value = landing
  off.set(from - landing)
  void off.to(0, velocity === undefined ? undefined : { velocity })
}

/* What this scrubber last wrote: the model coming back with it is our own echo, not a move from outside. */
let written: string | null = null
function commit(landing: number) {
  const next = formatTimeOfDay(landing)
  if (next === props.modelValue) return
  written = next
  emit("update:modelValue", next)
}
function land(landing: number, velocity?: number) {
  glideTo(landing, velocity)
  commit(landing)
}

// A model changed from outside glides the ruler to it.
watch(
  () => props.modelValue,
  (value) => {
    // Our own write arrives a tick later; by then a wheel or a hand may already have moved on.
    if (value === written) return
    const m = modelMinutes()
    if (m !== base.value && !gesture.dragging.value) glideTo(m)
  },
)

/* Ticks per step crossed, a firmer one per hour. Never at mount: only a moving ruler sounds. */
const sound = useSound()
watch(
  () => Math.floor(position.value / props.step),
  (now, was) => {
    if (now === was) return
    const crossed = Math.max(now, was) * props.step
    sound.play(crossed % 60 === 0 ? "tap" : "tick")
  },
)

/* The readout and the slider's value: the step under the mark. */
const shown = computed(() => snap(position.value))
const time = useTimeConfig()
const locale = useLocale(() => props.locale)
const text = (m: number) => displayTimeOfDay(m, props.hourCycle ?? time.value.hourCycle ?? 24, locale.value)

/*
 * Throw → landing. The coast is the kit's momentum distance for the release
 * speed (exponential friction, time constant COAST ms), capped, then snapped
 * to the step.
 * The spring takes SEED of the hand's speed, so it neither stalls nor
 * overshoots the landing it already knows.
 */
const COAST = 320
const SEED = 0.5
let pressAt = 0
const gesture = useGesture(root, {
  axis: "x",
  enabled: () => !props.disabled,
  onPress() {
    // Catch the ruler where it is, mid-glide.
    pressAt = position.value
    base.value = pressAt
    off.set(0)
    root.value?.focus({ preventScroll: true })
  },
  onDrag(state) {
    const dx = state.movement.x
    base.value = fit(pressAt - dx / props.pxPerMinute)
  },
  onDragEnd(state) {
    if (state.cancelled) return land(snap(pressAt))
    const v = (-state.velocity.x * 1000) / props.pxPerMinute // minutes per second
    const coast = clamp(-momentumDistance(state.velocity.x, COAST) / props.pxPerMinute, -props.maxCoast, props.maxCoast)
    land(snap(position.value + coast), v * SEED)
  },
  onTap(event) {
    const box = root.value?.getBoundingClientRect()
    if (!box) return
    const dx = event.clientX - (box.left + box.width / 2)
    land(snap(pressAt + dx / props.pxPerMinute))
  },
})

function onKeydown(event: KeyboardEvent) {
  if (props.disabled) return
  const s = props.step
  const by: Record<string, number> = {
    ArrowRight: s,
    ArrowLeft: -s,
    ArrowUp: s,
    ArrowDown: -s,
    PageUp: 60,
    PageDown: -60,
  }
  let next: number
  if (event.key in by) next = snap(base.value + by[event.key]!)
  else if (event.key === "Home") next = snap(lo.value)
  else if (event.key === "End") next = snap(hi.value)
  else return
  event.preventDefault()
  land(next)
}

/*
 * The wheel (useWheelValue): a notch is one step, toward later as it rolls
 * down, and quick notches add up (the landing moves on, the glide retargets).
 * A sideways swipe or Shift + wheel moves the ruler under the fingers, pixel
 * for pixel, and settles on the step once they rest. An up/down touchpad swipe
 * is the page's unless the scrubber has focus; at min or max the page scrolls on.
 */
let wheelTarget: number | null = null
const onWheel = useWheelValue({
  enabled: () => !props.disabled && !gesture.dragging.value,
  page: () => width.value,
  notch(dir) {
    const from = wheelTarget ?? base.value
    const next = snap(from + dir * props.step)
    if (next === snap(from)) return false // at an end: the page's to scroll
    wheelTarget = next
    land(next)
    return true
  },
  notchRest: () => (wheelTarget = null),
  pixels(delta) {
    // On from where the ruler is going, not where a glide has got to: notches just rolled are not lost.
    const next = fit(base.value + delta / props.pxPerMinute)
    if (Math.abs(next - base.value) < 0.01) return false // nowhere to go that way
    wheelTarget = null
    base.value = next
    return true
  },
  rest: () => land(snap(base.value)),
})

/* The ticks in view (plus a margin), one per five minutes. */
const TICK = 5
const ticks = computed(() => {
  const w = width.value
  if (!w) return []
  const half = w / 2
  const span = half / props.pxPerMinute + TICK * 2
  const centre = position.value
  const out: { m: number; x: number; h: number; ink: number; tag: number; hour: boolean; label: string | null }[] = []
  for (let m = Math.ceil((centre - span) / TICK) * TICK; m <= centre + span; m += TICK) {
    if (m < 0 || m >= MINUTES_PER_DAY) continue
    const x = (m - centre) * props.pxPerMinute
    // 1 at the mark, 0 at the edge: height and ink both fall off with it.
    const near = clamp(1 - Math.abs(x) / half, 0, 1)
    const fall = near * near * (3 - 2 * near)
    const kind = m % 60 === 0 ? 1 : m % 30 === 0 ? 0.72 : m % 15 === 0 ? 0.58 : 0.44
    const outside = m < lo.value || m > hi.value
    out.push({
      m,
      x,
      h: kind * (0.38 + 0.62 * fall),
      ink: (outside ? 0.35 : 1) * (0.12 + 0.88 * fall),
      // The hour's number gives way at the mark: the readout above says it, and the mark would cut it.
      tag: clamp((Math.abs(x) - 14) / 22, 0, 1),
      hour: m % 60 === 0,
      label: m % 60 === 0 ? text(m) : null,
    })
  }
  return out
})

const menu = computed<ContextMenuItemDef[]>(() => {
  const d = new Date()
  return [
    { label: labels.value.now, icon: "lucide:clock", onSelect: () => land(snap(d.getHours() * 60 + d.getMinutes())) },
    { label: labels.value.roundHour, disabled: base.value % 60 === 0, onSelect: () => land(snap(Math.round(base.value / 60) * 60)) },
    { label: labels.value.hourEarlier, separatorBefore: true, disabled: base.value - 60 < lo.value, onSelect: () => land(snap(base.value - 60)) },
    { label: labels.value.hourLater, disabled: base.value + 60 > hi.value, onSelect: () => land(snap(base.value + 60)) },
  ]
})

const ui = useUi<TimeScrubberPart>(
  "timeScrubber",
  () => ({
    root: "flex w-full flex-col items-center gap-2 select-none",
    readout: "text-3xl font-semibold tabular-nums text-ink",
    ruler: "relative h-14 w-full touch-pan-y overflow-hidden rounded-control outline-none lp-state focus-visible:ring-2 focus-visible:ring-ring",
    tick: "pointer-events-none absolute bottom-2 left-1/2 origin-bottom rounded-full bg-ink",
    tickLabel: "pointer-events-none absolute top-0.5 left-1/2 whitespace-nowrap text-[10px] tabular-nums text-muted",
    mark: "pointer-events-none absolute inset-y-1 left-1/2 w-0.5 -translate-x-1/2 rounded-full bg-brand",
  }),
  () => props.ui,
)

const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-time-scrubber data-part="root" :data-disabled="disabled || undefined" @contextmenu="forwardContextMenu">
    <LpContextMenu :items="disabled ? [] : menu">
      <div class="contents">
        <!-- The readout folds away and back with `hideReadout`, taking the
             gap under it along (pulled back by the negative margin). -->
        <LpCollapse :open="!hideReadout" class="-mb-2">
          <div class="pb-2">
            <LpNumberFlow
              data-part="readout"
              aria-hidden="true"
              :class="ui.readout"
              :value="shown"
              :format="text"
              :duration="260"
              :animate-on-mount="false"
            />
          </div>
        </LpCollapse>
        <div
          ref="root"
          role="slider"
          :tabindex="disabled ? -1 : 0"
          :aria-label="labels.name"
          :aria-valuemin="lo"
          :aria-valuemax="hi"
          :aria-valuenow="shown"
          :aria-valuetext="text(shown)"
          :aria-disabled="disabled || undefined"
          data-part="ruler"
          dir="ltr"
:class="[ui.ruler, disabled ? 'cursor-not-allowed opacity-55' : gesture.dragging.value ? 'cursor-grabbing' : 'cursor-grab']"
          @keydown="onKeydown"
          @wheel="onWheel"
        >
          <span
            v-for="t in ticks"
            :key="t.m"
            data-part="tick"
            :data-hour="t.hour || undefined"
            :class="[ui.tick, t.hour ? 'w-0.5' : 'w-px']"
            :style="{ height: `${t.h * 26}px`, opacity: t.ink, translate: `${t.x}px 0` }"
            aria-hidden="true"
          />
          <span
            v-for="t in ticks.filter((t) => t.label)"
            :key="`l${t.m}`"
            :class="ui.tickLabel"
            data-part="tickLabel"
            :style="{ transform: `translateX(calc(${t.x}px - 50%))`, opacity: t.ink * t.tag }"
            aria-hidden="true"
          >{{ t.label }}</span>
          <!-- The fixed mark the time reads off. -->
          <span data-part="mark" :class="ui.mark" aria-hidden="true" />
        </div>
      </div>
    </LpContextMenu>
  </div>
</template>
