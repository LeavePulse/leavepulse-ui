<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** What an assistant or a background agent is doing. */
export type AgentState = "idle" | "thinking" | "searching" | "writing" | "waiting" | "done" | "error"

/** Wording of LpAgentStatus: one line per state, `{s}` is the elapsed seconds. */
export type AgentStatusLabels = Record<AgentState, string> & { elapsed: string }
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
import { computed, onBeforeUnmount, ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import LpIcon from "./LpIcon.vue"
import LpShinyText from "./LpShinyText.vue"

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
    elapsed: "{s}s",
  },
  () => props.labels,
)

const working = computed(() => ["thinking", "searching", "writing"].includes(props.state))
const line = computed(() => props.label ?? labels.value[props.state])

/* Seconds since the run started: from the first working state to done/error/idle. */
const seconds = ref(0)
let timer = 0
let startedAt = 0
watch(
  working,
  (on) => {
    if (typeof window === "undefined") return
    if (on && !timer) {
      startedAt = Date.now()
      seconds.value = 0
      timer = window.setInterval(() => (seconds.value = Math.floor((Date.now() - startedAt) / 1000)), 1000)
    } else if (!on && timer) {
      window.clearInterval(timer)
      timer = 0
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => window.clearInterval(timer))

const TONE: Record<AgentState, string> = {
  idle: "text-muted",
  thinking: "text-brand",
  searching: "text-brand",
  writing: "text-brand",
  waiting: "text-warning",
  done: "text-action",
  error: "text-danger",
}
const ORB = { sm: "size-4", md: "size-5", lg: "size-7" } as const
const TEXT = { sm: "text-xs", md: "text-sm", lg: "text-base" } as const

const { class: rootClass, attrs: rest } = useMergedAttrs(() => `inline-flex items-center gap-2 ${TEXT[props.size]}`)
</script>

<template>
  <span v-bind="rest" :class="rootClass" :data-state="state" data-lp-agent-status>
    <span
      class="lp-agent-orb relative grid shrink-0 place-items-center rounded-full transition-colors duration-[var(--duration-medium)]"
      :class="[ORB[size], TONE[state]]"
      :data-state="state"
      role="img"
      :aria-label="orbOnly ? line : undefined"
      :aria-hidden="orbOnly ? undefined : 'true'"
    >
      <span class="lp-agent-orb__glow absolute inset-0 rounded-full" />
      <span class="lp-agent-orb__core absolute inset-[18%] rounded-full" />
      <Transition
        enter-active-class="transition-[opacity,scale] duration-[var(--duration-medium)] ease-[var(--ease-settle)]"
        enter-from-class="scale-50 opacity-0"
        leave-active-class="transition-opacity duration-[var(--duration-fast)]"
        leave-to-class="opacity-0"
      >
        <LpIcon v-if="state === 'done'" key="done" name="lucide:check" class="relative text-ink-inverse" :size="size === 'lg' ? 16 : 11" />
        <LpIcon v-else-if="state === 'error'" key="error" name="lucide:x" class="relative text-ink-inverse" :size="size === 'lg' ? 16 : 11" />
        <span v-else-if="state === 'writing'" key="writing" class="relative flex gap-[2px]">
          <span v-for="i in 3" :key="i" class="lp-agent-orb__dot size-[3px] rounded-full bg-ink-inverse" :style="{ animationDelay: `${i * 140}ms` }" />
        </span>
      </Transition>
    </span>
    <span v-if="!orbOnly" class="flex min-w-0 items-baseline gap-1.5" role="status" aria-live="polite">
      <LpShinyText v-if="working" tone="neutral" class="truncate font-medium">{{ line }}</LpShinyText>
      <span v-else class="truncate font-medium" :class="state === 'idle' ? 'text-muted' : 'text-ink'">{{ line }}</span>
      <span v-if="elapsed && (working || seconds > 0)" class="shrink-0 text-xs tabular-nums text-muted" aria-hidden="true">
        {{ labels.elapsed.replace("{s}", String(seconds)) }}
      </span>
    </span>
  </span>
</template>

<style>
.lp-agent-orb__glow {
  background: conic-gradient(from 0deg, currentColor, transparent 40%, currentColor 70%, transparent);
  filter: blur(1.5px);
  opacity: 0.55;
}
.lp-agent-orb__core {
  background: currentColor;
  box-shadow: 0 0 10px currentColor;
}
.lp-agent-orb[data-state="thinking"] .lp-agent-orb__glow {
  animation: lp-agent-spin 1.4s linear infinite;
}
.lp-agent-orb[data-state="thinking"] .lp-agent-orb__core {
  animation: lp-agent-morph 1.8s ease-in-out infinite;
}
.lp-agent-orb[data-state="searching"] .lp-agent-orb__glow {
  animation: lp-agent-spin 0.8s var(--ease-travel) infinite;
}
.lp-agent-orb[data-state="writing"] .lp-agent-orb__core {
  inset: 6%;
}
.lp-agent-orb[data-state="writing"] .lp-agent-orb__glow,
.lp-agent-orb[data-state="done"] .lp-agent-orb__glow,
.lp-agent-orb[data-state="error"] .lp-agent-orb__glow,
.lp-agent-orb[data-state="idle"] .lp-agent-orb__glow {
  opacity: 0;
}
.lp-agent-orb[data-state="done"] .lp-agent-orb__core,
.lp-agent-orb[data-state="error"] .lp-agent-orb__core {
  inset: 0;
  box-shadow: none;
}
.lp-agent-orb[data-state="idle"] .lp-agent-orb__core {
  inset: 30%;
  box-shadow: none;
}
.lp-agent-orb[data-state="waiting"] .lp-agent-orb__core {
  animation: lp-agent-breathe 2.4s ease-in-out infinite;
}
.lp-agent-orb__core {
  transition: inset var(--duration-medium) var(--ease-emphasized), box-shadow var(--duration-medium) var(--ease-emphasized);
}
.lp-agent-orb__dot {
  animation: lp-agent-dot 1s ease-in-out infinite;
}
@keyframes lp-agent-spin {
  to {
    rotate: 1turn;
  }
}
@keyframes lp-agent-morph {
  0%,
  100% {
    border-radius: 50%;
    scale: 1;
  }
  33% {
    border-radius: 42% 58% 55% 45%;
    scale: 0.86;
  }
  66% {
    border-radius: 58% 42% 45% 55%;
    scale: 1.06;
  }
}
@keyframes lp-agent-breathe {
  50% {
    scale: 0.78;
    opacity: 0.7;
  }
}
@keyframes lp-agent-dot {
  0%,
  100% {
    translate: 0 0;
    opacity: 0.55;
  }
  40% {
    translate: 0 -2px;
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
