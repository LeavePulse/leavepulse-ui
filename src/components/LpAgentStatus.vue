<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** What an assistant or a background agent is doing. */
export type AgentState = "idle" | "thinking" | "searching" | "writing" | "waiting" | "done" | "error"

/** Wording of LpAgentStatus: one line per state. The elapsed time uses the kit's `time` units. */
export type AgentStatusLabels = Record<AgentState, string>

/** The agent status's parts, for its `ui` prop, `lpConfig({ ui: { agentStatus } })` and `[data-part]` CSS. */
export type AgentStatusPart = "root" | "mark" | "outcome" | "icon" | "line" | "label" | "elapsed"
</script>

<script setup lang="ts">
/*
 * What an assistant is up to, as a mark and a line: thinking, searching,
 * writing, waiting on the person, done or failed. For a chat's last turn, a
 * background job's row, a command bar while it works.
 *
 *   <LpAgentStatus :state="state" />
 *   <LpAgentStatus state="searching" label="Reading 12 sources" elapsed />
 *   <LpAgentStatus :state="state" mark="rays" pill :steps="['Reading', 'Comparing', 'Drafting']" />
 *   <LpAgentStatus :state="state" mark="pixel" elapsed elapsed-format="tenths" />    ▦ Thinking 2.1s
 *
 * - The mark changes its motion with the state. The orb (default) swirls
 *   while thinking, sweeps while searching, pulses its dots while writing,
 *   breathes slowly while waiting. `rays` turn a ring of rays while the agent
 *   works; `pixel` lights a 3×3 grid corner to corner (LpLoader's grid). On
 *   done or error every mark gives way to a tick or a cross that lands with
 *   an overshoot.
 * - The line shines while the agent works and stops shining when it is done;
 *   `label` replaces the state's own word. `steps` makes the line roll to the
 *   next step every `stepEvery` ms while the agent works (staying on the
 *   last), and roll on to "Done" at the end.
 * - `elapsed` counts the run: "2m 5s", or with `elapsedFormat="tenths"` a
 *   counter whose digits roll ("2.1s").
 * - `pill` draws it as a raised capsule whose width eases as the line changes.
 * - `orb-only` drops the line (the state still names the mark for a screen
 *   reader). The line changes are announced politely through the kit's live
 *   region, the finish ("Done, 6s") included; orb-only marks announce only
 *   the finish or the failure.
 * - Under reduced motion the marks hold still, only their colour changes, and
 *   the line and the tick land without travel.
 */
import { useNow } from "../composables/useNow"
import { DEFAULT_UNIT_LABELS, formatElapsed, type TimeUnitLabels } from "./timeSpan"
import { computed, onBeforeUnmount, ref, watch } from "vue"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useAnnounce } from "../composables/useAnnounce"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useInView } from "../composables/useInView"
import LpCollapse from "./LpCollapse.vue"
import LpIcon from "./LpIcon.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import LpLoader from "./LpLoader.vue"
import LpNumberFlow from "./LpNumberFlow.vue"
import LpRollingText from "./LpRollingText.vue"
import LpShift from "./LpShift.vue"
import LpShinyText from "./LpShinyText.vue"
import { toneLook } from "./tone"

const props = withDefaults(
  defineProps<{
    state?: AgentState
    /** The line, in place of the state's own word. */
    label?: string
    /** Lines to roll through while the agent works, one every `stepEvery` ms; the line stays on the last until the state changes. */
    steps?: string[]
    /** Ms each step stays before the line rolls to the next, 800..6000. */
    stepEvery?: number
    /** Count the seconds since the agent started working. */
    elapsed?: boolean
    /** How the count is written: `clock` "2m 5s", whole seconds; `tenths` "2.1s", its digits rolling. */
    elapsedFormat?: "clock" | "tenths"
    /** The mark beside the line: a swirling `orb`, turning `rays`, or a 3×3 `pixel` grid. */
    mark?: "orb" | "rays" | "pixel"
    /** Draw it as a raised capsule; its width eases as the line changes. */
    pill?: boolean
    size?: "sm" | "md" | "lg"
    /** Only the mark; the line is still the mark's accessible name. */
    orbOnly?: boolean
    labels?: Partial<AgentStatusLabels>
    /**
     * Class overrides per part: root, mark (the orb, rays or pixels), outcome
     * (the done or error badge over the mark), icon (its tick or cross), line
     * (the text beside the mark), label (the rolling words), elapsed (the count).
     */
    ui?: UiOverrides<AgentStatusPart>
    /**
     * Right-click menu: Copy (the line, with the time when counted), Stop
     * while working when `stop` is listened to, then `menuItems`. Default on;
     * false leaves the browser's own.
     */
    menu?: boolean
    /** The app's actions, below the built-ins. Given (or a `stop` listener), the status is a Tab stop, so Shift+F10 reaches them. */
    menuItems?: ContextMenuItemDef[]
    /** Listening to `stop` offers Stop in the menu while the agent works (a prop, so the status can tell someone listens). */
    onStop?: () => void
  }>(),
  { state: "thinking", size: "md", stepEvery: 2000, elapsedFormat: "clock", mark: "orb", menu: true },
)

const labels = useLabels<AgentStatusLabels>(
  "agentStatus",
  {
    idle: "Ready",
    thinking: "Thinking",
    searching: "Searching",
    writing: "Writing",
    waiting: "Waiting for you",
    done: "Done",
    error: "Something went wrong",
  },
  () => props.labels,
)

const working = computed(() => ["thinking", "searching", "writing"].includes(props.state))
const settled = computed(() => props.state === "done" || props.state === "error")

/* The steps: a new run starts on the first, then the line moves on every stepEvery ms until the last. */
const step = ref(0)
let stepTimer: ReturnType<typeof setTimeout> | undefined
const stopSteps = () => {
  if (stepTimer !== undefined) clearTimeout(stepTimer)
  stepTimer = undefined
}
function nextStep() {
  stopSteps()
  if (!working.value || step.value >= (props.steps?.length ?? 0) - 1) return
  stepTimer = setTimeout(() => {
    step.value++
    nextStep()
  }, Math.min(6000, Math.max(800, props.stepEvery)))
}
watch(
  working,
  (on, was) => {
    if (on && !was) step.value = 0
    nextStep()
  },
  { immediate: true },
)
watch(() => props.steps?.length ?? 0, () => stepTimer === undefined && nextStep())
onBeforeUnmount(stopSteps)

const line = computed(() => {
  const steps = props.steps
  if (working.value && steps?.length) return steps[Math.min(step.value, steps.length - 1)]!
  return props.label ?? labels.value[props.state]
})

/* Time since the run started, on the kit's clock (useNow: drift-free, asleep in a hidden tab), written as LpPipeline writes it ("2m 5s"). */
const startedAt = ref(0)
const endedAt = ref(0)
watch(
  working,
  (on) => {
    if (on && !startedAt.value) {
      startedAt.value = Date.now()
      endedAt.value = 0
    } else if (!on && startedAt.value) {
      endedAt.value = Date.now()
    }
  },
  { immediate: true },
)
watch(
  () => props.state,
  (s) => {
    // A new run after a finished one starts the count again.
    if (s === "idle") startedAt.value = endedAt.value = 0
  },
)
const tenths = computed(() => props.elapsedFormat === "tenths")
const now = useNow(() => props.elapsed && working.value, { nextIn: (t) => (tenths.value ? 100 - (t % 100) : 1000 - (t % 1000)) })
const units = useLabels<TimeUnitLabels>("time", DEFAULT_UNIT_LABELS)
const spent = computed(() => (startedAt.value ? (endedAt.value || now.value) - startedAt.value : 0))
const elapsedText = computed(() => formatElapsed(Math.floor(spent.value / 1000) * 1000, units.value))
const elapsedTenths = computed(() => Math.floor(spent.value / 100) / 10)
const showElapsed = computed(() => props.elapsed && props.state !== "idle" && (working.value || spent.value >= (tenths.value ? 100 : 1000)))

/*
 * What a screen reader hears: every change of the line, and the finish with
 * the time it took. An orb-only mark (a row of jobs) speaks only its outcome.
 */
const live = useAnnounce()
watch(
  [line, settled],
  () => {
    if (props.orbOnly && !settled.value) return
    const took = props.elapsed && settled.value && spent.value >= 1000 ? `, ${elapsedText.value}` : ""
    live.say(line.value + took)
  },
  { immediate: true },
)

/* Each state speaks in one of the kit's tones; the classes come from tone.ts, so a theme recolours them. */
const TONE: Record<AgentState, string> = {
  idle: "text-muted",
  thinking: toneLook("brand").text,
  searching: toneLook("brand").text,
  writing: toneLook("brand").text,
  waiting: toneLook("warning").text,
  done: toneLook("success").text,
  error: toneLook("danger").text,
}
const ORB = { sm: "size-4", md: "size-5", lg: "size-7" } as const
const ICON = { sm: 10, md: 12, lg: 16 } as const
const RAYS = 8

/* The mark only moves while it can be seen. */
const { el: orb, inView } = useInView({ idle: false })
const TEXT = { sm: "text-xs", md: "text-sm", lg: "text-base" } as const
const PILL = { sm: "px-2.5 py-1", md: "px-3 py-1.5", lg: "px-4 py-2" } as const

const ui = useUi<AgentStatusPart>(
  "agentStatus",
  () => ({
    root:
      `inline-flex items-center gap-2 ${TEXT[props.size]}` +
      (props.pill ? ` ${PILL[props.size]} rounded-pill border border-line bg-surface-raised shadow-sm` : ""),
    mark: "relative grid shrink-0 place-items-center",
    outcome: "absolute inset-0 grid place-items-center rounded-full",
    icon: "text-ink-inverse",
    line: "flex min-w-0 items-baseline gap-1.5",
    label: "min-w-0 font-medium",
    elapsed: "shrink-0 text-xs tabular-nums text-muted",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

const { host, tabindex, mark: menuMark, ring } = useReadingMenu({
  menu: () => props.menu,
  menuItems: () => props.menuItems,
  focusable: () => !!props.onStop,
  items: (b) => [
    b.copyItem(showElapsed.value ? `${line.value} (${elapsedText.value})` : line.value),
    ...(props.onStop && working.value
      ? [{ label: b.labels.value.stop, icon: "lucide:circle-slash", danger: true, onSelect: () => props.onStop?.() }]
      : []),
  ],
})
</script>

<template>
  <span
    v-bind="rest"
    :class="[rootClass, ring]"
    :tabindex="tabindex"
    :data-lp-menu-host="menuMark"
    :data-state="state"
    :data-mark="mark"
    data-lp-agent-status
    data-part="root"
    @contextmenu="host.onContextMenu"
  >
    <span
      ref="orb"
      data-part="mark"
      data-lp-progress
      :class="[ui.mark, ORB[size], TONE[state], mark === 'orb' ? 'lp-agent-orb' : 'lp-agent-mark']"
      :data-state="state"
      :data-paused="inView ? undefined : ''"
      role="img"
      :aria-label="orbOnly ? line : undefined"
      :aria-hidden="orbOnly ? undefined : 'true'"
    >
      <!-- A sphere with two soft lights drifting inside it and a sheen on top;
           done and error flood it with their colour. Only transform and
           opacity move, so it never repaints. -->
      <span v-if="mark === 'orb'" class="lp-agent-orb__body">
        <span class="lp-agent-orb__light lp-agent-orb__light--a" />
        <span class="lp-agent-orb__light lp-agent-orb__light--b" />
        <span class="lp-agent-orb__sweep" />
        <span class="lp-agent-orb__fill" />
        <span class="lp-agent-orb__sheen" />
      </span>
      <!-- Rays or pixels while there is something to wait for; they shrink away as the tick lands. -->
      <Transition
        v-else
        enter-active-class="transition-[opacity,scale] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none"
        enter-from-class="scale-50 opacity-0"
        leave-active-class="absolute transition-[opacity,scale] duration-(--duration-fast) ease-(--ease-emphasized) motion-reduce:transition-none"
        leave-to-class="scale-50 opacity-0"
      >
        <svg v-if="mark === 'rays' && !settled" key="rays" viewBox="0 0 24 24" class="lp-agent-rays size-full" aria-hidden="true">
          <line
            v-for="i in RAYS"
            :key="i"
            x1="12"
            y1="2.5"
            x2="12"
            y2="7"
            stroke="currentColor"
            stroke-width="2.4"
            stroke-linecap="round"
            :opacity="0.25 + (0.75 * i) / RAYS"
            :transform="`rotate(${(i * 360) / RAYS} 12 12)`"
          />
        </svg>
        <span v-else-if="mark === 'pixel' && !settled" key="pixel" class="lp-agent-pixel grid place-items-center" aria-hidden="true">
          <LpLoader variant="grid" :size="size" :delay="0" :min-visible="0" />
        </span>
      </Transition>
      <!-- The outcome lands past its size and settles back (--ease-spring). -->
      <Transition
        enter-active-class="transition-[opacity,scale,rotate] duration-(--duration-slow) ease-(--ease-spring) motion-reduce:transition-none"
        enter-from-class="scale-0 -rotate-45 opacity-0"
        leave-active-class="transition-[opacity,scale] duration-(--duration-fast) motion-reduce:transition-none"
        leave-to-class="scale-75 opacity-0"
      >
        <span
          v-if="settled"
          :key="state"
          :class="[ui.outcome, mark === 'orb' ? '' : 'bg-current']"
          data-lp-agent-outcome
          data-part="outcome"
        >
          <LpIcon :name="state === 'done' ? 'lucide:check' : 'lucide:x'" :class="ui.icon" data-part="icon" :size="ICON[size]" />
        </span>
        <span v-else-if="mark === 'orb' && state === 'writing'" key="writing" class="relative flex gap-[2px]">
          <span v-for="i in 3" :key="i" class="lp-agent-orb__dot size-[3px] rounded-full bg-white" :style="{ animationDelay: `${i * 140}ms` }" />
        </span>
      </Transition>
    </span>
    <component :is="pill ? LpShift : 'span'" v-if="!orbOnly" v-bind="pill ? { axis: 'width' } : {}" class="min-w-0" aria-hidden="true">
      <span :class="ui.line" data-lp-agent-line data-part="line">
        <LpRollingText :value="line" align="start" :class="ui.label" data-part="label">
          <template #default="{ value }">
            <LpShinyText v-if="working && value === line" tone="neutral">{{ value }}</LpShinyText>
            <span v-else :class="state === 'idle' ? 'text-muted' : 'text-ink'">{{ value }}</span>
          </template>
        </LpRollingText>
        <!-- The count folds in and out sideways; the line's gap folds with it
             (pulled back by the negative margin), so the label never jumps. -->
        <LpCollapse :open="showElapsed" axis="width" class="-ms-1.5 flex shrink-0">
          <span class="flex shrink-0 whitespace-nowrap ps-1.5">
          <LpNumberFlow
            v-if="tenths"
            :value="elapsedTenths"
            :decimals="1"
            :suffix="units.s"
            :duration="90"
            :animate-on-mount="false"
            trend="up"
            :class="ui.elapsed"
            data-lp-agent-elapsed
            data-part="elapsed"
          />
          <span v-else :class="ui.elapsed" data-lp-agent-elapsed data-part="elapsed">{{ elapsedText }}</span>
          </span>
        </LpCollapse>
      </span>
    </component>
    <LpLiveRegion :text="live.text" />
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </span>
</template>

<style>
.lp-agent-orb__body {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 9999px;
  background: color-mix(in oklab, currentColor 22%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, currentColor 45%, transparent);
  transition: scale var(--duration-slow) var(--ease-emphasized), opacity var(--duration-medium) var(--ease-emphasized);
}
.lp-agent-orb__light {
  position: absolute;
  inset: -15%;
  border-radius: 9999px;
  will-change: transform;
  transition: opacity var(--duration-medium) var(--ease-emphasized);
}
.lp-agent-orb__light--a {
  background: radial-gradient(circle at 50% 50%, currentColor 0 18%, transparent 52%);
  animation: lp-agent-drift-a 3.2s ease-in-out infinite;
}
.lp-agent-orb__light--b {
  background: radial-gradient(circle at 50% 50%, color-mix(in oklab, currentColor 55%, white) 0 12%, transparent 44%);
  animation: lp-agent-drift-b 4.4s ease-in-out infinite;
}
.lp-agent-orb__sweep {
  position: absolute;
  inset: 0;
  border-radius: 9999px;
  background: conic-gradient(from 0deg, transparent 0 62%, color-mix(in oklab, currentColor 50%, white) 88%, transparent 100%);
  opacity: 0;
  will-change: transform;
  transition: opacity var(--duration-medium) var(--ease-emphasized);
}
.lp-agent-orb__fill {
  position: absolute;
  inset: 0;
  border-radius: 9999px;
  background: currentColor;
  scale: 0;
  transition: scale var(--duration-slow) var(--ease-settle);
}
.lp-agent-orb__sheen {
  position: absolute;
  inset: 0;
  border-radius: 9999px;
  background: radial-gradient(circle at 32% 26%, rgb(255 255 255 / 0.55), transparent 38%);
  pointer-events: none;
}

/* Thinking: the lights wander. Searching: faster, and a beam sweeps round. */
.lp-agent-orb[data-state="searching"] .lp-agent-orb__light--a {
  animation-duration: 1.6s;
}
.lp-agent-orb[data-state="searching"] .lp-agent-orb__light--b {
  animation-duration: 2.2s;
}
.lp-agent-orb[data-state="searching"] .lp-agent-orb__sweep {
  opacity: 1;
  animation: lp-agent-turn 1.1s linear infinite;
}
/* Writing: the lights slow down under the dots. */
.lp-agent-orb[data-state="writing"] .lp-agent-orb__light {
  animation-duration: 6s;
  opacity: 0.7;
}
/* Waiting: the whole sphere breathes. */
.lp-agent-orb[data-state="waiting"] .lp-agent-orb__body {
  animation: lp-agent-breathe 2.6s ease-in-out infinite;
}
/* Done, error: flooded with colour, still. */
.lp-agent-orb:is([data-state="done"], [data-state="error"]) .lp-agent-orb__fill {
  scale: 1;
}
.lp-agent-orb:is([data-state="done"], [data-state="error"], [data-state="idle"]) .lp-agent-orb__light {
  animation-play-state: paused;
}
/* Idle: dim and still. */
.lp-agent-orb[data-state="idle"] .lp-agent-orb__body {
  opacity: 0.55;
  scale: 0.8;
}
.lp-agent-orb[data-paused] *,
.lp-agent-orb[data-paused] {
  animation-play-state: paused !important;
}
.lp-agent-orb__dot {
  animation: lp-agent-dot 1s ease-in-out infinite;
}
@keyframes lp-agent-drift-a {
  0%,
  100% {
    transform: translate(-22%, -14%);
  }
  33% {
    transform: translate(18%, -20%);
  }
  66% {
    transform: translate(6%, 22%);
  }
}
@keyframes lp-agent-drift-b {
  0%,
  100% {
    transform: translate(20%, 18%);
  }
  40% {
    transform: translate(-18%, 10%);
  }
  75% {
    transform: translate(4%, -22%);
  }
}
@keyframes lp-agent-turn {
  to {
    transform: rotate(1turn);
  }
}
@keyframes lp-agent-breathe {
  0%,
  100% {
    scale: 1;
  }
  50% {
    scale: 0.82;
  }
}
@keyframes lp-agent-dot {
  0%,
  100% {
    transform: translateY(0);
    opacity: 0.55;
  }
  40% {
    transform: translateY(-2px);
    opacity: 1;
  }
}
/* Rays: the ring turns while the agent works, stands dimmed otherwise. */
.lp-agent-rays {
  animation: lp-agent-turn 1.1s linear infinite;
  transition: opacity var(--duration-medium) var(--ease-emphasized);
}
.lp-agent-mark:not([data-state="thinking"], [data-state="searching"], [data-state="writing"]) .lp-agent-rays,
.lp-agent-mark:not([data-state="thinking"], [data-state="searching"], [data-state="writing"]) .lp-loader-cell {
  animation-play-state: paused;
}
.lp-agent-mark:is([data-state="idle"], [data-state="waiting"]) :is(.lp-agent-rays, .lp-agent-pixel) {
  opacity: 0.55;
}
.lp-agent-mark[data-state="searching"] .lp-agent-rays {
  animation-duration: 0.7s;
}
.lp-agent-mark[data-paused] * {
  animation-play-state: paused !important;
}
@media (prefers-reduced-motion: reduce) {
  .lp-agent-orb *,
  .lp-agent-orb,
  .lp-agent-rays {
    animation: none !important;
  }
}
</style>
