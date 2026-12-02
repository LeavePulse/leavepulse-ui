<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The slide confirm's parts, for its `ui` prop, `lpConfig({ ui: { slideConfirm } })` and `[data-part]` CSS. */
export type SlideConfirmPart = "root" | "fill" | "label" | "status" | "knob" | "icon"

/** Wording of LpSlideConfirm. */
export type SlideConfirmLabels = {
  /** The track's text before it is slid, when the default slot gives none. */
  slide: string
  /** Said while the `action` runs. */
  busy: string
  /** The track's text once confirmed. */
  done: string
}
</script>

<script setup lang="ts">
/*
 * Slide to confirm: the knob has to be carried the length of the track before
 * anything happens. For an action whose cost a click undersells (wipe a
 * server, send a payout, revoke every key) and where a dialog would be one
 * more box to click through without reading.
 *
 *   <LpSlideConfirm tone="danger" :action="wipe">Slide to wipe the server</LpSlideConfirm>
 *
 * - Let go before the end (90% of the way) and the knob slides back; nothing
 *   is sent. A tap only nudges it toward the end, to show which way it goes.
 * - At the end it emits `confirm` and runs `action` with a spinner in the
 *   knob; a failure slides it back and becomes an error toast (or the `error`
 *   event, when the app listens), success shows `done` for `resetAfter` ms.
 * - Keys: it is a slider. Arrow keys step it a quarter of the way, End
 *   carries it to the end (and confirms), Home and Escape take it back.
 * - Follows the reading direction: in a right-to-left page it slides left.
 */
import { computed, ref, useId, useSlots } from "vue"
import { useActionFailure } from "../composables/actionFailure"
import { clamp } from "../composables/clamp"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import { useSound } from "../sound/useSound"

import { useGesture } from "../composables/useGesture"
import { nodeWindow } from "../composables/useView"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpIcon from "./LpIcon.vue"
import LpLoader from "./LpLoader.vue"
import LpShinyText from "./LpShinyText.vue"
import { toneLook, type ToneName } from "./tone"

const props = withDefaults(
  defineProps<{
    /** Work the slide confirms. While it runs the knob spins and the slider is locked. */
    action?: () => unknown
    disabled?: boolean
    tone?: ToneName
    size?: "sm" | "md"
    /** The knob's icon. */
    icon?: string
    /** Ms the `done` state stays before the slider is ready again; 0 keeps it done. */
    resetAfter?: number
    labels?: Partial<SlideConfirmLabels>
    /**
     * Classes for the parts: root (the track), fill (the tinted run behind the
     * knob), label (the text area), status (the busy or done word), knob (the
     * handle), icon (the knob's icon).
     */
    ui?: UiOverrides<SlideConfirmPart>
  }>(),
  { tone: "brand", size: "md", icon: "lucide:chevrons-right", resetAfter: 2000 },
)

const emit = defineEmits<{
  /** Slid to the end (before `action` runs). */
  (e: "confirm"): void
  /** The `action` finished (or, without one, the slide confirmed). */
  (e: "done", value: unknown): void
  /** The `action` failed. Listening turns the kit's own error toast off. */
  (e: "error", error: unknown): void
}>()

const labels = useLabels<SlideConfirmLabels>(
  "slideConfirm",
  { slide: "Slide to confirm", busy: "Working…", done: "Done" },
  () => props.labels,
)
const slots = useSlots()
const labelId = useId()
const fail = useActionFailure(emit)

/* Past this share of the way, letting go confirms. */
const COMMIT_AT = 0.9
const KEY_STEP = 0.25

const track = ref<HTMLElement | null>(null)
const knob = ref<HTMLElement | null>(null)
const progress = ref(0)
const phase = ref<"idle" | "busy" | "done">("idle")
let resetTimer = 0

const look = computed(() => toneLook(props.tone))
const locked = computed(() => props.disabled || phase.value !== "idle")

/* How far the knob can travel in px, and which way is forward, read when a drag starts. */
let travel = 1
let forward = 1
let startProgress = 0

function measure() {
  const t = track.value
  const k = knob.value
  if (!t || !k) return
  // The knob sits `--pad` from the top as from either end.
  travel = Math.max(1, t.clientWidth - k.offsetWidth - 2 * k.offsetTop)
  forward = nodeWindow(t).getComputedStyle(t).direction === "rtl" ? -1 : 1
}

// On the track, not the knob: until the press passes the slop nothing is
// captured, and a quick first move of a mouse would already be off a knob
// this small. Only a press on the knob starts it.
const gesture = useGesture(track, {
  enabled: () => !locked.value,
  axis: "x",
  onPress: (event) => !!knob.value?.contains(event.target as Node),
  onDragStart() {
    measure()
    startProgress = progress.value
  },
  onDrag(state) {
    progress.value = clamp(startProgress + (forward * state.movement.x) / travel, 0, 1)
  },
  onDragEnd(state) {
    if (!state.cancelled && progress.value >= COMMIT_AT) void commit()
    else progress.value = 0
  },
  onTap: () => nudge(),
})
const dragging = gesture.dragging

function nudge() {
  if (locked.value || !knob.value || prefersReducedMotion()) return
  measure()
  const shift = `${forward * 14}px 0`
  knob.value.animate([{ translate: "0" }, { translate: shift }, { translate: "0" }], {
    duration: durationToken("duration-slow", 320, knob.value),
    easing: easingToken("ease-settle", undefined, knob.value),
  })
}

const sound = useSound()

async function commit() {
  progress.value = 1
  phase.value = "busy"
  sound.play("confirm")
  emit("confirm")
  try {
    const value = props.action ? await props.action() : undefined
    phase.value = "done"
    emit("done", value)
    if (props.resetAfter > 0) {
      window.clearTimeout(resetTimer)
      resetTimer = window.setTimeout(reset, props.resetAfter)
    }
  } catch (error) {
    fail(error)
    reset()
  }
}

/** Back to the start, ready for another slide. */
function reset() {
  window.clearTimeout(resetTimer)
  phase.value = "idle"
  progress.value = 0
}
defineExpose({ reset })

function onKeydown(event: KeyboardEvent) {
  if (locked.value) return
  const el = event.currentTarget as HTMLElement
  const rtl = nodeWindow(el).getComputedStyle(el).direction === "rtl"
  const step: Record<string, number> = {
    ArrowRight: rtl ? -KEY_STEP : KEY_STEP,
    ArrowLeft: rtl ? KEY_STEP : -KEY_STEP,
    ArrowUp: KEY_STEP,
    ArrowDown: -KEY_STEP,
  }
  let next: number
  if (event.key in step) next = progress.value + step[event.key]!
  else if (event.key === "End") next = 1
  else if (event.key === "Home" || event.key === "Escape") next = 0
  else return
  event.preventDefault()
  progress.value = clamp(next, 0, 1)
  if (progress.value >= 1) void commit()
}

/* A knob carried halfway by keys and then left goes back, as a released drag does. */
function onBlur() {
  if (phase.value === "idle") progress.value = 0
}

/* The track is the knob, its padding on both sides and the 1px border: the knob sits dead centre. */
const SIZES = {
  sm: "[--knob:2rem] text-xs",
  md: "[--knob:2.5rem] text-sm",
} as const

const ui = useUi<SlideConfirmPart>(
  "slideConfirm",
  () => ({
    root: [
      "relative isolate flex h-[calc(var(--knob)+2*var(--pad)+2px)] w-80 max-w-full select-none items-center overflow-hidden rounded-full border border-line bg-surface-soft font-semibold lp-state [--pad:0.25rem]",
      SIZES[props.size],
      props.disabled ? "opacity-55" : "",
    ].join(" "),
    fill: "pointer-events-none absolute inset-y-0 start-0 rounded-full",
    label: "pointer-events-none flex min-w-0 flex-1 items-center justify-center truncate ps-[calc(var(--knob)+2*var(--pad))] pe-4",
    status: "animate-[rise-in_var(--duration-fast)_var(--ease-emphasized)] [--rise:3px] motion-reduce:animate-none",
    knob: "absolute top-(--pad) grid size-(--knob) touch-pan-y place-items-center rounded-full text-ink-inverse shadow-[0_4px_12px_color-mix(in_srgb,var(--color-ink)_22%,transparent)] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
    icon: "rtl:-scale-x-100",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

const ease = computed(() => (dragging.value ? "none" : "inset-inline-start var(--duration-medium) var(--ease-settle), width var(--duration-medium) var(--ease-settle)"))
const along = computed(() => `calc((100% - var(--knob) - 2 * var(--pad)) * ${progress.value})`)
const knobStyle = computed(() => ({
  insetInlineStart: `calc(var(--pad) + ${along.value})`,
  background: look.value.color,
  transition: ease.value,
}))
const fillStyle = computed(() => ({
  width: `calc(var(--knob) + 2 * var(--pad) + ${along.value})`,
  background: look.value.soft,
  transition: ease.value,
}))

const shownText = computed(() =>
  phase.value === "done" ? labels.value.done : phase.value === "busy" ? labels.value.busy : undefined,
)
const valueText = computed(() => shownText.value ?? `${Math.round(progress.value * 100)}%`)
</script>

<template>
  <div ref="track" data-part="root" v-bind="rest" :class="rootClass" data-lp-slide-confirm :data-state="phase">
    <span :class="ui.fill" :style="fillStyle" aria-hidden="true" data-part="fill" />
    <span
      :class="ui.label"
      data-part="label"
      :style="{ opacity: shownText ? 1 : Math.max(0, 1 - progress * 1.6) }"
      aria-hidden="true"
    >
      <span v-if="shownText" :class="[ui.status, look.text]" data-part="status">{{ shownText }}</span>
      <LpShinyText v-else tone="neutral" :paused="disabled" class="truncate">
        <slot>{{ labels.slide }}</slot>
      </LpShinyText>
    </span>
    <div
      ref="knob"
      role="slider"
      :tabindex="disabled ? -1 : 0"
      :aria-label="slots.default ? undefined : labels.slide"
      :aria-labelledby="slots.default ? labelId : undefined"
      :aria-valuemin="0"
      :aria-valuemax="100"
      :aria-valuenow="Math.round(progress * 100)"
      :aria-valuetext="valueText"
      :aria-disabled="locked ? 'true' : undefined"
      :aria-busy="phase === 'busy' ? 'true' : undefined"
      :class="[ui.knob, locked ? 'cursor-default' : dragging ? 'cursor-grabbing' : 'cursor-grab']"
      data-part="knob"
      :style="knobStyle"
      data-lp-slide-knob
      @keydown="onKeydown"
      @blur="onBlur"
    >
      <LpLoader v-if="phase === 'busy'" size="inline" tone="current" :delay="0" />
      <LpIcon v-else :name="phase === 'done' ? 'lucide:check' : icon" :size="size === 'sm' ? 16 : 18" :class="ui.icon" data-part="icon" />
    </div>
    <!-- The slot's words name the slider for a screen reader. -->
    <span v-if="slots.default" :id="labelId" class="sr-only"><slot /></span>
  </div>
</template>
