<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** What an assistant or a background agent is doing. */
export type AgentState = "idle" | "thinking" | "searching" | "writing" | "waiting" | "done" | "error"

/** Wording of LpAgentStatus: one line per state. The elapsed time uses the kit's `time` units. */
export type AgentStatusLabels = Record<AgentState, string>
</script>

<script setup lang="ts">
/*
 * What an assistant is up to, as an orb and a line: thinking, searching,
 * writing, waiting on the person, done or failed. For a chat's last turn, a
 * background job's row, a command bar while it works.
 *
 *   <LpAgentStatus :state="state" />
 *   <LpAgentStatus state="searching" label="Reading 12 sources" elapsed />
 *
 * - The orb is one shape that changes its motion with the state: it swirls
 *   while thinking, sweeps while searching, pulses its dots while writing,
 *   breathes slowly while waiting, and settles into a tick or a cross.
 * - The line shines while the agent works and stops shining when it is done;
 *   `label` replaces the state's own word, `elapsed` counts the seconds of
 *   the current run.
 * - `orb-only` drops the line (the state still names the orb for a screen
 *   reader). The line changes are announced politely.
 * - Under reduced motion the orb holds still and only its colour changes.
 */
import { useNow } from "../composables/useNow"
import { DEFAULT_UNIT_LABELS, formatElapsed, type TimeUnitLabels } from "./timeSpan"
import { computed, ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useInView } from "../composables/useInView"
import LpIcon from "./LpIcon.vue"
import LpShinyText from "./LpShinyText.vue"
import { toneLook } from "./tone"

const props = withDefaults(
  defineProps<{
    state?: AgentState
    /** The line, in place of the state's own word. */
    label?: string
    /** Count the seconds since the agent started working. */
    elapsed?: boolean
    size?: "sm" | "md" | "lg"
    /** Only the orb; the line is still the orb's accessible name. */
    orbOnly?: boolean
    labels?: Partial<AgentStatusLabels>
  }>(),
  { state: "thinking", size: "md" },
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
const line = computed(() => props.label ?? labels.value[props.state])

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
const now = useNow(() => props.elapsed && working.value)
const units = useLabels<TimeUnitLabels>("time", DEFAULT_UNIT_LABELS)
const spent = computed(() => (startedAt.value ? (endedAt.value || now.value) - startedAt.value : 0))
const elapsedText = computed(() => formatElapsed(Math.floor(spent.value / 1000) * 1000, units.value))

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

/* The orb only moves while it can be seen. */
const { el: orb, inView } = useInView()
const TEXT = { sm: "text-xs", md: "text-sm", lg: "text-base" } as const

const { class: rootClass, attrs: rest } = useMergedAttrs(() => `inline-flex items-center gap-2 ${TEXT[props.size]}`)
</script>

<template>
  <span v-bind="rest" :class="rootClass" :data-state="state" data-lp-agent-status>
    <span
      ref="orb"
      class="lp-agent-orb relative grid shrink-0 place-items-center"
      :class="[ORB[size], TONE[state]]"
      :data-state="state"
      :data-paused="inView ? undefined : ''"
      role="img"
      :aria-label="orbOnly ? line : undefined"
      :aria-hidden="orbOnly ? undefined : 'true'"
    >
      <!-- A sphere with two soft lights drifting inside it and a sheen on top;
           done and error flood it with their colour. Only transform and
           opacity move, so it never repaints. -->
      <span class="lp-agent-orb__body">
        <span class="lp-agent-orb__light lp-agent-orb__light--a" />
        <span class="lp-agent-orb__light lp-agent-orb__light--b" />
        <span class="lp-agent-orb__sweep" />
        <span class="lp-agent-orb__fill" />
        <span class="lp-agent-orb__sheen" />
      </span>
      <Transition
        enter-active-class="transition-[opacity,scale] duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
        enter-from-class="scale-50 opacity-0"
        leave-active-class="transition-[opacity,scale] duration-[var(--duration-fast)] motion-reduce:transition-none"
        leave-to-class="scale-75 opacity-0"
      >
        <LpIcon v-if="state === 'done'" key="done" name="lucide:check" class="relative text-ink-inverse" :size="ICON[size]" />
        <LpIcon v-else-if="state === 'error'" key="error" name="lucide:x" class="relative text-ink-inverse" :size="ICON[size]" />
        <span v-else-if="state === 'writing'" key="writing" class="relative flex gap-[2px]">
          <span v-for="i in 3" :key="i" class="lp-agent-orb__dot size-[3px] rounded-full bg-white" :style="{ animationDelay: `${i * 140}ms` }" />
        </span>
      </Transition>
    </span>
    <span v-if="!orbOnly" class="flex min-w-0 items-baseline gap-1.5" role="status" aria-live="polite">
      <LpShinyText v-if="working" tone="neutral" class="truncate font-medium">{{ line }}</LpShinyText>
      <span v-else class="truncate font-medium" :class="state === 'idle' ? 'text-muted' : 'text-ink'">{{ line }}</span>
      <span v-if="elapsed && state !== 'idle' && (working || spent >= 1000)" class="shrink-0 text-xs tabular-nums text-muted" aria-hidden="true">
        {{ elapsedText }}
      </span>
    </span>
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
@media (prefers-reduced-motion: reduce) {
  .lp-agent-orb *,
  .lp-agent-orb {
    animation: none !important;
  }
}
</style>
