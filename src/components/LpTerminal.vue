<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The terminal's parts, for its `ui` prop, `lpConfig({ ui: { terminal } })` and `[data-part]` CSS. */
export type TerminalPart = "root" | "bar" | "body" | "line" | "prompt" | "command" | "cursor" | "output"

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

/** Wording of LpTerminal: its right-click menu and its name. */
export type TerminalLabels = {
  copy: string
  replay: string
  /** The window's name to a screen reader when there is no `title`. */
  name: string
}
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
 * - Its right-click menu copies every command and plays the script again;
 *   Shift+F10 / the menu key open it from the copy button, or from the window
 *   itself (a Tab stop then) when the script has no command to copy.
 */
import WindowBar from "./WindowBar.vue"
import { computed, onBeforeUnmount, ref, watch } from "vue"
import { prefersReducedMotion } from "../composables/easing"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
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
    /**
     * Classes for the parts: root (the window), bar (the title bar), body (the
     * script area), line (each line), prompt (the `$` before a command),
     * command (a command's text), cursor (the typing caret), output (an output
     * line's text, over its tone).
     */
    ui?: UiOverrides<TerminalPart>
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

const labels = useLabels<TerminalLabels>("terminal", { copy: "Copy the commands", replay: "Play again", name: "Terminal" }, () => props.labels)
const clipboard = useClipboard()
const menu = computed<ContextMenuItemDef[]>(() => [
  { label: labels.value.copy, icon: "lucide:copy", onSelect: () => void clipboard.copy(props.lines.filter((l) => l.type === "command").map((l) => l.text).join("\n")) },
  { label: labels.value.replay, icon: "lucide:rotate-ccw", onSelect: play },
])

const firstCommand = computed(() => props.lines.find((l) => l.type === "command")?.text)
/*
 * The window is dark in every theme, and the tones are the theme's: a light
 * theme's are dark, for a light page, and vanished here. Each keeps its hue and
 * is raised to a lightness that reads on this ground; one light enough stays.
 */
const LIFT = "supports-[color:oklch(from_white_l_c_h)]:text-[oklch(from_currentcolor_max(l,0.68)_c_h)]"
const toneText = (tone?: string) => (tone === "muted" || !tone ? "text-muted-strong" : toneLook(tone).text)
const ui = useUi<TerminalPart>(
  "terminal",
  () => ({
    root: "overflow-hidden rounded-card border border-line bg-[oklch(0.17_0_0)] text-[oklch(0.92_0_0)] shadow-panel",
    bar: "",
    body: "min-h-24 p-4 font-mono text-[13px] leading-6",
    line: "",
    prompt: "me-2 text-brand",
    command: "",
    cursor: "ms-px inline-block h-4 w-2 translate-y-0.5 animate-pulse bg-white/70",
    output: "",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
// Template:
// Shift+F10 / the menu key on the copy button open the menu; a script
// with no command has no copy button, so the window takes the Tab stop.
// (Here, not as an HTML comment at the template's root: in dev that makes the root a fragment, so $el,
// a parent's v-hint and attribute fallthrough miss the element.)
</script>

<template>
  <div
    ref="el"
    data-part="root"
    :tabindex="firstCommand ? undefined : 0"
    role="group"
    :aria-label="title || labels.name"
    v-bind="rest"
    :class="[rootClass, 'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface']"
    data-lp-terminal
    @contextmenu="forwardContextMenu"
  >
    <!-- The menu inside the root, so the component stays one element (a Transition, v-show and $el work on it). -->
    <LpContextMenu :items="menu" :title="title">
    <div class="contents">
    <WindowBar :title="title" dark :class="ui.bar || undefined" data-part="bar">
      <template #actions><LpCopyButton v-if="firstCommand" :value="firstCommand" class="text-white/60" /></template>
    </WindowBar>
    <pre class="sr-only">{{ lines.map((l) => (l.type === "command" ? `${prompt} ${l.text}` : l.text)).join("\n") }}</pre>
    <div :class="ui.body" aria-hidden="true" data-part="body">
      <div v-for="(line, i) in lines.slice(0, shownLines + 1)" :key="i" :class="[ui.line, i === shownLines && line.type === 'output' ? 'hidden' : '']" data-part="line">
        <template v-if="line.type === 'command'">
          <span :class="ui.prompt" data-part="prompt"><span :class="LIFT">{{ prompt }}</span></span><span :class="ui.command || undefined" data-part="command">{{ i < shownLines ? line.text : line.text.slice(0, typed) }}</span><span v-if="i === shownLines" :class="ui.cursor" data-part="cursor" data-lp-ambient />
        </template>
        <span v-else :class="mergeClass(toneText(line.tone), ui.output)" data-part="output"><span :class="LIFT">{{ line.text }}</span></span>
      </div>
    </div>
      </div>
    </LpContextMenu>
  </div>
</template>
