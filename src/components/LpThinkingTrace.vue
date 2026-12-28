<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** One step of a reasoning trace: a line, and an optional quieter line under it. */
export interface ThinkingStep {
  label: string
  detail?: string
}

/**
 * Wording of LpThinkingTrace. `{time}` is the run's length, written with the
 * kit's `time` units ("6s"); `{count}` is the number of steps, in either line.
 */
export type ThinkingTraceLabels = {
  /** The header while the steps are still arriving. */
  thinking: string
  /** The header once the run is over, folded into one line. */
  thoughtFor: string
  /** The folded header when the run's length is not known (`seconds: null`, a turn restored from history). */
  steps: string
  /** Context menu: open the folded steps. */
  show: string
  /** Context menu: fold the steps away. */
  hide: string
  /** Context menu: copy the steps as text. */
  copy: string
}
</script>

<script setup lang="ts">
/*
 * How an assistant got to its answer, step by step, then out of the way.
 *
 *   <LpThinkingTrace :steps="['Reading the question', 'Checking the calendar', 'Drafting a reply']" />
 *   <LpThinkingTrace :steps="live" live :done="finished" />      steps fed as they come
 *   <LpThinkingTrace :steps="saved" done :seconds="null" />       restored: "Steps: 3"
 *
 * - Steps arrive one at a time on a rail of bullets, `interval` ms apart
 *   (1100 by default): each fades and rises into place, the newest one's
 *   bullet pulses and its words shimmer while the run is going.
 * - `live` hands the pacing to the caller: every step in `steps` shows as
 *   soon as it is in the list, and the run ends when `done` turns on.
 * - When the run is over the trace folds into one line, "Thought for 6s ▾",
 *   the header rolling from "Thinking" to it. The line is a button
 *   (Enter/Space, aria-expanded) that opens the steps again; right-click or
 *   Shift+F10 on it offers show/hide and copying the steps as text.
 * - The finish is announced ("Thought for 6s"). Under reduced motion the steps
 *   appear and fold without travel; the pacing stays, since it is content.
 */
import { computed, onBeforeUnmount, ref, useId, watch } from "vue"
import { useClipboard } from "../composables/useClipboard"
import { useAnnounce } from "../composables/useAnnounce"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpCollapse from "./LpCollapse.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import LpRollingText from "./LpRollingText.vue"
import LpShinyText from "./LpShinyText.vue"
import { DEFAULT_UNIT_LABELS, formatElapsed, type TimeUnitLabels } from "./timeSpan"

type Part = "root" | "header" | "rail" | "step" | "bullet" | "label" | "detail"

const props = withDefaults(
  defineProps<{
    /** The steps, in order: a line each, or `{ label, detail }`. */
    steps: (string | ThinkingStep)[]
    /** Ms between two steps arriving when the trace paces itself, 500..2400. Ignored with `live`. */
    interval?: number
    /** The caller feeds the steps as they happen: each shows when it is in `steps`, and `done` ends the run. */
    live?: boolean
    /** The run is over: show every step and fold. Without `live` the run also ends by itself, one interval after the last step. */
    done?: boolean
    /**
     * The run's length in seconds for "Thought for", 0..3600. Default: measured
     * from mount (or `replay()`) to the end. `null`: the length is not known
     * (a turn restored from history), and the folded line counts the steps
     * instead ("Steps: 4").
     */
    seconds?: number | null
    /** Fold into the one line when the run ends. Off, the steps stay open. */
    foldOnDone?: boolean
    labels?: Partial<ThinkingTraceLabels>
    ui?: UiOverrides<Part>
  }>(),
  { interval: 1100, live: false, done: false, foldOnDone: true },
)

const emit = defineEmits<{
  /** The run ended, after `seconds` of thinking (0 when `seconds` is null). */
  (e: "done", seconds: number): void
}>()

/** Whether the steps are showing. Open while the run is going; it folds when it ends (`foldOnDone`). */
const open = defineModel<boolean>("open", { default: true })

const text = useLabels<ThinkingTraceLabels>(
  "thinkingTrace",
  { thinking: "Thinking", thoughtFor: "Thought for {time}", steps: "Steps: {count}", show: "Show steps", hide: "Hide steps", copy: "Copy steps" },
  () => props.labels,
)
const units = useLabels<TimeUnitLabels>("time", DEFAULT_UNIT_LABELS)

const all = computed<ThinkingStep[]>(() => props.steps.map((s) => (typeof s === "string" ? { label: s } : s)))
const pace = computed(() => Math.min(2400, Math.max(500, props.interval)))

/* The pacing: how many steps are out, and whether the run is over. */
const shown = ref(props.live || props.done ? all.value.length : Math.min(1, all.value.length))
const finished = ref(false)
const startedAt = ref(Date.now())
const endedAt = ref(0)
let timer: ReturnType<typeof setTimeout> | undefined
const stop = () => {
  if (timer !== undefined) clearTimeout(timer)
  timer = undefined
}

const visible = computed(() => all.value.slice(0, props.live || finished.value ? all.value.length : shown.value))

const unknownLength = computed(() => props.seconds === null)
const spent = computed(() =>
  typeof props.seconds === "number"
    ? Math.max(0, props.seconds)
    : unknownLength.value
      ? 0
      : Math.max(1, Math.round(((endedAt.value || Date.now()) - startedAt.value) / 1000)),
)
const thought = computed(() =>
  (unknownLength.value ? text.value.steps : text.value.thoughtFor)
    .replace("{time}", formatElapsed(spent.value * 1000, units.value))
    .replace("{count}", String(all.value.length)),
)
const head = computed(() => (finished.value ? thought.value : text.value.thinking))

const live = useAnnounce()

function finish(quietly = false) {
  if (finished.value) return
  stop()
  finished.value = true
  endedAt.value = Date.now()
  if (props.foldOnDone) open.value = false
  if (!quietly) {
    live.say(thought.value)
    emit("done", spent.value)
  }
}

function schedule() {
  stop()
  if (props.live || finished.value) return
  if (shown.value < all.value.length) {
    timer = setTimeout(() => {
      shown.value++
      schedule()
    }, pace.value)
  } else if (shown.value > 0) {
    timer = setTimeout(() => finish(), pace.value)
  }
}

// A trace that is over from the start (an old message) shows folded, and says nothing.
if (props.done) finish(true)
else schedule()

watch(
  () => all.value.length,
  (n, was) => {
    // The first step of a list that was empty comes out at once; later ones keep the pace.
    if (!props.live && !finished.value && was === 0 && n > 0) shown.value = 1
    if (timer === undefined || shown.value >= (was ?? 0)) schedule()
  },
)
watch(
  () => props.done,
  (on) => {
    if (on) finish()
  },
)
watch(
  () => props.live,
  () => schedule(),
)
onBeforeUnmount(stop)

/** Play the run again from the first step (the timed trace), reopened and re-timed. */
function replay() {
  stop()
  finished.value = false
  endedAt.value = 0
  startedAt.value = Date.now()
  shown.value = props.live ? all.value.length : Math.min(1, all.value.length)
  open.value = true
  if (props.done) finish()
  else schedule()
}
defineExpose({ replay })

const working = computed(() => !finished.value)
const bodyId = useId()

const clipboard = useClipboard()
const menu = computed<ContextMenuItemDef[]>(() => [
  {
    label: open.value ? text.value.hide : text.value.show,
    icon: open.value ? "lucide:chevrons-down-up" : "lucide:unfold-vertical",
    onSelect: () => (open.value = !open.value),
  },
  {
    label: text.value.copy,
    icon: "lucide:copy",
    disabled: !visible.value.length,
    onSelect: () =>
      void clipboard.copy(
        [head.value, ...visible.value.map((s) => `- ${s.label}${s.detail ? `: ${s.detail}` : ""}`)].join("\n"),
      ),
  },
])

const ui = useUi<Part>(
  "thinkingTrace",
  () => ({
    root: "",
    header:
      "lp-press inline-flex max-w-full items-center gap-1 rounded-small text-sm font-medium text-muted outline-none transition-colors duration-(--duration-fast) hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
    rail: "relative mt-2 flex flex-col gap-2 pl-5",
    step: "relative text-sm",
    bullet: "absolute -left-5 top-[0.4em] grid size-3 place-items-center",
    label: "text-ink",
    detail: "mt-0.5 text-xs text-muted",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => `flex min-w-0 flex-col ${ui.value.root}`)
</script>

<template>
  <LpContextMenu :items="menu" :title="head">
    <div v-bind="rest" :class="rootClass" :data-state="working ? 'working' : 'done'" data-lp-thinking-trace>
      <button
        type="button"
        :class="ui.header"
        :aria-expanded="open ? 'true' : 'false'"
        :aria-controls="bodyId"
        data-part="header"
        @click="open = !open"
      >
        <LpRollingText :value="head" align="start" class="min-w-0">
          <template #default="{ value }">
            <LpShinyText v-if="value === text.thinking && working" tone="neutral">{{ value }}</LpShinyText>
            <span v-else>{{ value }}</span>
          </template>
        </LpRollingText>
        <LpIcon
          name="lucide:chevron-down"
          :size="14"
          class="shrink-0 transition-transform duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none"
          :class="open && 'rotate-180'"
        />
      </button>
      <LpCollapse :id="bodyId" v-model:open="open" keep-mounted>
        <TransitionGroup
          tag="ol"
          :class="ui.rail"
          data-part="rail"
          enter-active-class="transition-[opacity,translate] duration-(--duration-slow) ease-(--ease-emphasized) motion-reduce:transition-none"
          enter-from-class="translate-y-1.5 opacity-0"
        >
          <li
            v-for="(step, i) in visible"
            :key="i"
            :class="ui.step"
            :data-current="working && i === visible.length - 1 ? '' : undefined"
            data-part="step"
          >
            <!-- The rail: a line from this bullet down to the next one's. -->
            <span
              v-if="i < visible.length - 1"
              class="absolute -left-[0.875rem] top-[calc(0.4em+0.75rem)] -bottom-2 w-px bg-line"
              aria-hidden="true"
            />
            <span :class="ui.bullet" data-part="bullet" aria-hidden="true">
              <span class="lp-trace-bullet size-1.5 rounded-full bg-current" data-lp-progress />
            </span>
            <LpShinyText v-if="working && i === visible.length - 1" tone="ink" :class="ui.label" data-part="label">{{ step.label }}</LpShinyText>
            <span v-else :class="ui.label" data-part="label">{{ step.label }}</span>
            <p v-if="step.detail" :class="ui.detail" data-part="detail">{{ step.detail }}</p>
          </li>
        </TransitionGroup>
      </LpCollapse>
      <LpLiveRegion :text="live.text" />
    </div>
  </LpContextMenu>
</template>

<style>
.lp-trace-bullet {
  color: var(--color-muted);
}
/* The newest step's bullet, while the run is going: brand, with a ring that swells and fades. */
[data-lp-thinking-trace] [data-current] .lp-trace-bullet {
  color: var(--color-brand);
  animation: lp-trace-pulse 1.4s var(--ease-emphasized) infinite;
}
@keyframes lp-trace-pulse {
  0% {
    box-shadow: 0 0 0 0 color-mix(in oklab, currentColor 45%, transparent);
  }
  100% {
    box-shadow: 0 0 0 5px transparent;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-lp-thinking-trace] .lp-trace-bullet {
    animation: none;
  }
}
</style>
