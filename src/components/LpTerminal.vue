<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** One line of an LpTerminal script. */
export interface TerminalLine {
  /** A command is typed out after the prompt; output appears at once. */
  type: "command" | "output"
  text: string
  /** Output tone: success, warning, danger, muted. */
  tone?: string
  /** Pause before this line, ms. */
  delay?: number
}

/** Wording of LpTerminal's right-click menu. */
export type TerminalLabels = { copy: string; replay: string }
</script>

<script setup lang="ts">
/*
 * A terminal that plays a short script: "install in one command" on a landing
 * page, an onboarding demo, the empty state of a console tab.
 *
 *   <LpTerminal :lines="[{ type: 'command', text: 'curl -fsSL get.leavepulse.net | sh' }, { type: 'output', text: '✓ Agent installed', tone: 'success' }]" />
 *
 * - Commands type themselves out, output lines follow; it starts when
 *   scrolled into view and `loop` plays it again after a pause.
 * - The first command has a copy button. A screen reader gets the whole
 *   script as text at once; under reduced motion it is all there from the start.
 * - Its right-click menu copies every command and plays the script again.
 */
import { computed, onBeforeUnmount, ref, watch } from "vue"
import { prefersReducedMotion } from "../composables/easing"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useReveal } from "../composables/useReveal"
import { useClipboard } from "../composables/useClipboard"
import { useLabels } from "../composables/useLpConfig"
import { forwardContextMenu } from "../composables/menuRoot"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpCopyButton from "./LpCopyButton.vue"
import { toneLook } from "./tone"

const props = withDefaults(
  defineProps<{
    lines: TerminalLine[]
    title?: string
    prompt?: string
    /** Typing speed, ms per character. */
    speed?: number
    loop?: boolean
    labels?: Partial<TerminalLabels>
  }>(),
  { prompt: "$", speed: 35, loop: false },
)

const { el, revealed } = useReveal({ threshold: 0.4 })
/* How far the script has played: whole lines, then characters of the next. */
const shownLines = ref(0)
const typed = ref(0)
let timer: ReturnType<typeof setTimeout> | undefined

function play() {
  clearTimeout(timer)
  if (prefersReducedMotion()) {
    shownLines.value = props.lines.length
    return
  }
  shownLines.value = 0
  typed.value = 0
  step()
}
function step() {
  const line = props.lines[shownLines.value]
  if (!line) {
    if (props.loop) timer = setTimeout(play, 3000)
    return
  }
  if (line.type === "command" && typed.value < line.text.length) {
    timer = setTimeout(() => {
      typed.value++
      step()
    }, typed.value === 0 ? (line.delay ?? 400) : props.speed)
    return
  }
  timer = setTimeout(() => {
    shownLines.value++
    typed.value = 0
    step()
  }, line.type === "command" ? 250 : (line.delay ?? 180))
}
watch(revealed, (now) => now && play(), { immediate: true })
// A script that arrives (or changes) after it came into view plays then.
watch(() => props.lines, () => revealed.value && play(), { deep: true })
onBeforeUnmount(() => clearTimeout(timer))

const labels = useLabels<TerminalLabels>("terminal", { copy: "Copy the commands", replay: "Play again" }, () => props.labels)
const clipboard = useClipboard()
const menu = computed<ContextMenuItemDef[]>(() => [
  { label: labels.value.copy, icon: "lucide:copy", onSelect: () => void clipboard.copy(props.lines.filter((l) => l.type === "command").map((l) => l.text).join("\n")) },
  { label: labels.value.replay, icon: "lucide:rotate-ccw", onSelect: play },
])

const firstCommand = computed(() => props.lines.find((l) => l.type === "command")?.text)
const toneText = (tone?: string) => (tone === "muted" || !tone ? "text-muted-strong" : toneLook(tone).text)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => "overflow-hidden rounded-card border border-line bg-[oklch(0.17_0_0)] text-[oklch(0.92_0_0)] shadow-panel")
</script>

<template>
  <div ref="el" v-bind="rest" :class="rootClass" data-lp-terminal @contextmenu="forwardContextMenu">
    <!-- The menu inside the root, so the component stays one element (a Transition, v-show and $el work on it). -->
    <LpContextMenu :items="menu" :title="title">
    <div class="contents">
    <div class="flex h-9 items-center gap-3 border-b border-white/10 px-3">
      <span class="flex gap-1.5" aria-hidden="true"><span class="size-2.5 rounded-full bg-danger/70" /><span class="size-2.5 rounded-full bg-accent/70" /><span class="size-2.5 rounded-full bg-action/70" /></span>
      <span class="flex-1 text-center text-xs text-white/50">{{ title }}</span>
      <LpCopyButton v-if="firstCommand" :value="firstCommand" class="text-white/60" />
    </div>
    <pre class="sr-only">{{ lines.map((l) => (l.type === "command" ? `${prompt} ${l.text}` : l.text)).join("\n") }}</pre>
    <div class="min-h-24 p-4 font-mono text-[13px] leading-6" aria-hidden="true">
      <div v-for="(line, i) in lines.slice(0, shownLines + 1)" :key="i" :class="i === shownLines && line.type === 'output' ? 'hidden' : ''">
        <template v-if="line.type === 'command'">
          <span class="me-2 text-brand">{{ prompt }}</span><span>{{ i < shownLines ? line.text : line.text.slice(0, typed) }}</span><span v-if="i === shownLines" class="ms-px inline-block h-4 w-2 translate-y-0.5 animate-pulse bg-white/70" />
        </template>
        <span v-else :class="toneText(line.tone)">{{ line.text }}</span>
      </div>
    </div>
      </div>
    </LpContextMenu>
  </div>
</template>
