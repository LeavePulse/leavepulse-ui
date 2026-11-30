<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpConsoleInput. */
export type ConsoleInputLabels = {
  /** The field's name. */
  input: string
  placeholder: string
  send: string
  /** Read out when Tab has several completions: `{n}` of them. */
  completions: string
  /** The right-click menu. */
  copy: string
  paste: string
  clear: string
  recent: string
  clearHistory: string
}
</script>

<script setup lang="ts">
/*
 * The line under a server console where commands are typed: RCON, a bot's
 * shell, an admin prompt. Sits under LpLogViewer.
 *
 *   <LpConsoleInput history-key="console:survival" :complete="completeCommand" @submit="run" />
 *
 * - Enter sends (`submit` with the trimmed line) and clears; empty lines are
 *   not sent.
 * - ↑ / ↓ walk back through what was sent (the draft being typed is kept and
 *   comes back at the bottom); `history-key` remembers it across reloads.
 * - Tab completes from `complete(line)` (sync or async): one match fills in,
 *   several are listed above the line and Tab cycles through them; Escape
 *   closes the list.
 * - `prompt` is the symbol before the line ("›" by default, "$", "/").
 * - Its right-click menu, as on the kit's other fields that hold a value:
 *   copy the line, paste at the caret, clear it, pick one of the recent
 *   commands back into the line, or forget the history.
 */
import { computed, nextTick, ref, watch } from "vue"
import { useClipboard } from "../composables/useClipboard"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { usePersisted } from "../composables/usePersisted"
import { forwardContextMenu } from "../composables/menuRoot"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"

const props = withDefaults(
  defineProps<{
    /** Completions for the line as typed: whole replacement lines, best first. */
    complete?: (line: string) => string[] | Promise<string[]>
    /** Remember the history under this key (the kit's storage). */
    historyKey?: string
    /** Most lines kept in the history. */
    historySize?: number
    prompt?: string
    disabled?: boolean
    labels?: Partial<ConsoleInputLabels>
  }>(),
  { historySize: 100, prompt: "›", disabled: false },
)
const emit = defineEmits<{ (e: "submit", line: string): void }>()
const line = defineModel<string>({ default: "" })
const labels = useLabels<ConsoleInputLabels>(
  "consoleInput",
  {
    input: "Command",
    placeholder: "Type a command…",
    send: "Send",
    completions: "{n} completions",
    copy: "Copy",
    paste: "Paste",
    clear: "Clear",
    recent: "Recent commands",
    clearHistory: "Clear history",
  },
  () => props.labels,
)

const stored = usePersisted<string[]>(() => props.historyKey || false, [])
const memory = ref<string[]>([])
const history = computed({
  get: () => (props.historyKey ? stored.value : memory.value),
  set: (v: string[]) => (props.historyKey ? (stored.value = v) : (memory.value = v)),
})

/* Walking the history: -1 is the draft being typed. */
let at = -1
let draft = ""
const input = ref<HTMLInputElement | null>(null)
const sendButton = ref<HTMLButtonElement | null>(null)

function submit() {
  const text = line.value.trim()
  if (!text || props.disabled) return
  emit("submit", text)
  const list = history.value.filter((h) => h !== text)
  history.value = [text, ...list].slice(0, props.historySize)
  line.value = ""
  at = -1
  closeCompletions()
}

function walk(step: 1 | -1) {
  const list = history.value
  if (!list.length) return
  if (at === -1) draft = line.value
  at = Math.max(-1, Math.min(list.length - 1, at + step))
  line.value = at === -1 ? draft : list[at]!
  requestAnimationFrame(() => input.value?.setSelectionRange(line.value.length, line.value.length))
}

const options = ref<string[]>([])
const picked = ref(-1)
const status = ref("")
function closeCompletions() {
  options.value = []
  picked.value = -1
}
async function tab(back: boolean) {
  if (!props.complete) return
  if (options.value.length) {
    const n = options.value.length
    picked.value = (picked.value + (back ? -1 : 1) + n) % n
    line.value = options.value[picked.value]!
    return
  }
  const asked = line.value
  const found = (await props.complete(asked)).filter((o) => o !== asked)
  // Typed on while the answer was coming: it is for a line that is gone.
  if (line.value !== asked) return
  if (found.length === 1) line.value = found[0]!
  else if (found.length > 1) {
    options.value = found.slice(0, 50)
    picked.value = -1
    status.value = labels.value.completions.replace("{n}", String(found.length))
  } else if (!back) {
    // Nothing to complete: Tab goes on, as it would anywhere, to the Send button.
    sendButton.value?.focus()
  }
}
watch(line, (v) => {
  if (picked.value >= 0 && options.value[picked.value] === v) return
  closeCompletions()
})

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Enter") {
    event.preventDefault()
    submit()
  } else if (event.key === "ArrowUp" && !options.value.length) {
    event.preventDefault()
    walk(1)
  } else if (event.key === "ArrowDown" && !options.value.length) {
    event.preventDefault()
    walk(-1)
  } else if (event.key === "Tab" && props.complete && (options.value.length || (line.value && !event.shiftKey))) {
    // Held only to cycle open completions or to ask for some; Shift+Tab leaves as usual.
    event.preventDefault()
    void tab(event.shiftKey)
  } else if (event.key === "Escape" && options.value.length) {
    event.preventDefault()
    closeCompletions()
  }
}

/* ── right-click menu ─────────────────────────────
   As on LpColorPicker: copy what is there, paste what the clipboard holds
   (at the caret, replacing a selection), plus what a command line has of its
   own: the recent commands, picked back into the line rather than sent, and
   a way to forget them. */
const clipboard = useClipboard()
function insertAtCaret(text: string) {
  const el = input.value
  const start = el?.selectionStart ?? line.value.length
  const end = el?.selectionEnd ?? line.value.length
  line.value = line.value.slice(0, start) + text + line.value.slice(end)
  void nextTick(() => {
    el?.focus()
    el?.setSelectionRange(start + text.length, start + text.length)
  })
}
async function paste() {
  try {
    // One line: a pasted block would otherwise send its first line on Enter and lose the rest.
    insertAtCaret((await navigator.clipboard.readText()).replace(/\s*\n\s*/g, " "))
  } catch {
    // Reading the clipboard needs a permission the user may not have granted.
  }
}
const menu = computed<ContextMenuItemDef[]>(() => {
  if (props.disabled) return []
  const recent = history.value.slice(0, 8)
  return [
    { label: labels.value.copy, icon: "lucide:copy", disabled: !line.value, onSelect: () => void clipboard.copy(line.value) },
    { label: labels.value.paste, icon: "lucide:clipboard", onSelect: paste },
    { label: labels.value.clear, icon: "lucide:eraser", disabled: !line.value, onSelect: () => { line.value = ""; input.value?.focus() } },
    {
      label: labels.value.recent,
      icon: "lucide:history",
      separatorBefore: true,
      disabled: !recent.length,
      children: recent.map((cmd) => ({ label: cmd, onSelect: () => { line.value = cmd; void nextTick(() => input.value?.focus()) } })),
    },
    { label: labels.value.clearHistory, icon: "lucide:trash-2", danger: true, disabled: !history.value.length, onSelect: () => (history.value = []) },
  ]
})

const { class: rootClass, attrs: rest } = useMergedAttrs(() => "relative flex items-center gap-2 rounded-control border border-line bg-surface-soft px-3 font-mono text-sm focus-within:border-brand focus-within:ring-2 focus-within:ring-ring")
defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-console-input @contextmenu="forwardContextMenu">
    <!-- The menu inside the root, so the component stays one element (a Transition, v-show and $el work on it). -->
    <LpContextMenu :items="menu" :title="labels.input">
    <div class="contents">
    <Transition
      enter-active-class="transition-[opacity,translate,scale] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      enter-from-class="opacity-0 translate-y-1 scale-[0.98]"
      leave-active-class="transition-opacity duration-[var(--duration-fast)] motion-reduce:transition-none"
      leave-to-class="opacity-0"
    >
    <ul
      v-if="options.length"
      class="absolute inset-x-0 bottom-full z-10 mb-1 flex max-h-48 origin-bottom list-none flex-col overflow-y-auto rounded-control border border-line bg-surface-raised p-1 shadow-panel"
      data-part="completions"
    >
      <li
        v-for="(o, i) in options"
        :key="o"
        class="cursor-pointer truncate rounded-inner px-2 py-1 transition-colors duration-[var(--duration-fast)]"
        :class="i === picked ? 'bg-brand-soft text-ink' : 'text-muted-strong hover:bg-ink/[0.04]'"
        @pointerdown.prevent="line = o; closeCompletions(); input?.focus()"
      >{{ o }}</li>
    </ul>
    </Transition>
    <span class="select-none text-brand" aria-hidden="true">{{ prompt }}</span>
    <input
      ref="input"
      v-model="line"
      type="text"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      enterkeyhint="send"
      :disabled="disabled"
      :aria-label="labels.input"
      :placeholder="labels.placeholder"
      class="h-9 min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted disabled:opacity-55"
      @keydown="onKeydown"
    />
    <button
      ref="sendButton"
      type="button"
      class="grid size-7 shrink-0 place-items-center rounded-control text-muted outline-none transition-colors hover:bg-ink/[0.06] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
      :aria-label="labels.send"
      :disabled="disabled || !line.trim()"
      @click="submit"
    >
      <LpIcon name="lucide:corner-down-left" :size="15" />
    </button>
    <p class="sr-only" role="status" aria-live="polite">{{ status }}</p>
      </div>
    </LpContextMenu>
  </div>
</template>
