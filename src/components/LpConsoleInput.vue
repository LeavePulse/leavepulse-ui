<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The console input's parts, for its `ui` prop, `lpConfig({ ui: { consoleInput } })` and `[data-part]` CSS. */
export type ConsoleInputPart = "root" | "completions" | "option" | "input" | "prompt" | "send"

/**
 * One completion: the whole line it makes, and how the list shows it. A plain
 * string is a line shown as is.
 */
export interface ConsoleCompletion {
  /** The line once taken (the ghost in the field shows what it adds). */
  line: string
  /** What the list shows: the word it puts in, say. Default: `line`. */
  label?: string
  /** A quieter note after it: an argument's type, a command's purpose. */
  detail?: string
  /** Iconify name before it (a command, a player, a world). */
  icon?: string
}

/** Wording of LpConsoleInput. */
export type ConsoleInputLabels = {
  /** The field's name. */
  input: string
  placeholder: string
  send: string
  /** Read out when completions appear: `{n}` of them. */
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
 * shell, an admin prompt. Sits under LpLogViewer. Built on LpGhostInput, as a
 * game's console works:
 *
 *   <LpConsoleInput history-key="console:survival" :complete="completeCommand" @submit="run" />
 *
 * - As you type, `complete(line, caret)` (sync or async; earlier requests
 *   dropped) lists what fits above the line: whole lines, or
 *   ConsoleCompletion with a label, a note and an icon (a server's own
 *   suggestions: a command tree's, say). Ctrl+Space (or Ctrl+I) asks at once,
 *   on an empty line too: what can be typed at all. ↑ ↓ pick one, and the picked one shows
 *   greyed in the line itself (LpGhostInput); Tab or → takes it. Escape
 *   closes the list until the line changes.
 * - With no list open, ↑ ↓ walk back through what was sent (the draft comes
 *   back at the bottom); `history-key` remembers it across reloads.
 * - Enter sends (`submit` with the trimmed line) and clears. Tab with nothing
 *   to take moves on, as Tab does anywhere.
 * - `prompt` is the symbol before the line.
 * - Right-click: copy the line, paste at the caret, clear it, pick a recent
 *   command back into the line, or forget the history.
 */
import LpButton from "./LpButton.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import { useAnnounce } from "../composables/useAnnounce"
import { computed, nextTick, ref, watch } from "vue"
import { useAsyncTask } from "../composables/useAsyncTask"
import { matchesCombo } from "../composables/useHotkeys"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { forwardContextMenu } from "../composables/menuRoot"
import { usePersisted } from "../composables/usePersisted"
import { OPTION_ITEM, POPOVER_PANEL } from "./dropdown"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpGhostInput from "./LpGhostInput.vue"
import LpIcon from "./LpIcon.vue"

const props = withDefaults(
  defineProps<{
    /**
     * What fits the line as typed, best first: whole replacement lines, or
     * ConsoleCompletion. `caret` is where the caret is (a UTF-16 index).
     */
    complete?: (line: string, caret: number) => (string | ConsoleCompletion)[] | Promise<(string | ConsoleCompletion)[]>
    /** Remember the history under this key (the kit's storage). */
    historyKey?: string
    /** Most lines kept in the history. */
    historySize?: number
    /** Most completions listed at once. */
    maxCompletions?: number
    prompt?: string
    disabled?: boolean
    labels?: Partial<ConsoleInputLabels>
    /**
     * Classes per part: root, completions (the list above the line), option
     * (a completion), input (the field), prompt (the mark before the line),
     * send (the send button).
     */
    ui?: UiOverrides<ConsoleInputPart>
  }>(),
  { historySize: 100, maxCompletions: 8, prompt: "›", disabled: false },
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

const field = ref<InstanceType<typeof LpGhostInput> | null>(null)
const inputEl = () => (field.value?.input as HTMLInputElement | null | undefined) ?? null
const uid = `lp-console-${Math.random().toString(36).slice(2, 8)}`

/* ── history ── */
const stored = usePersisted<string[]>(() => props.historyKey || false, [])
const memory = ref<string[]>([])
const history = computed({
  get: () => (props.historyKey ? stored.value : memory.value),
  set: (v: string[]) => (props.historyKey ? (stored.value = v) : (memory.value = v)),
})
let at = -1
let draft = ""
let walking = false
function walk(step: 1 | -1) {
  const list = history.value
  if (!list.length) return
  if (at === -1) draft = line.value
  at = Math.max(-1, Math.min(list.length - 1, at + step))
  walking = true
  line.value = at === -1 ? draft : list[at]!
  void nextTick(() => {
    walking = false
    inputEl()?.setSelectionRange(line.value.length, line.value.length)
  })
}

/* ── completions: the list above, the picked one as the ghost ── */
const options = ref<ConsoleCompletion[]>([])
const picked = ref(0)
const closedFor = ref<string | null>(null)
const status = useAnnounce()
const finder = useAsyncTask<ConsoleCompletion[]>()
const asCompletion = (o: string | ConsoleCompletion): ConsoleCompletion => (typeof o === "string" ? { line: o } : o)

/* Asks for what fits `text`; `always` asks on an empty line too (Ctrl+Space). */
function ask(text: string, always = false) {
  const complete = props.complete
  if (!complete || (!always && !text.trim())) {
    finder.cancel()
    options.value = []
    return
  }
  // A line the app put here (a shortcut button) is not in the field yet: its caret goes to the end.
  const el = inputEl()
  const caret = el?.value === text ? (el.selectionStart ?? text.length) : text.length
  const seen = new Set<string>()
  finder.run(
    async () =>
      (await complete(text, caret))
        .map(asCompletion)
        .filter((o) => o.line !== text && !seen.has(o.line) && !!seen.add(o.line))
        .slice(0, props.maxCompletions),
    {
      delay: always ? 0 : 60,
      apply: (found) => {
        options.value = found
        picked.value = 0
        status.say(found.length > 1 ? labels.value.completions.replace("{n}", String(found.length)) : "")
      },
      fail: () => (options.value = []),
    },
  )
}
watch(line, (text) => {
  if (walking) return
  at = -1
  if (closedFor.value !== text) closedFor.value = null
  ask(text)
})
const open = computed(() => options.value.length > 0 && closedFor.value !== line.value && !props.disabled)
// The ghost shows what the picked line adds; one that rewrites the middle of the line has no ghost (the list still shows it).
const suggestion = computed(() => {
  const o = open.value ? options.value[picked.value] : undefined
  return o && o.line.startsWith(line.value) ? o.line : null
})

function choose(i: number) {
  line.value = options.value[i]?.line ?? line.value
  options.value = []
  void nextTick(() => {
    const el = inputEl()
    el?.focus()
    el?.setSelectionRange(line.value.length, line.value.length)
  })
}

/* ── keys: Tab, → and Escape on the ghost are LpGhostInput's own ── */
function onKeydown(event: KeyboardEvent) {
  if (event.isComposing) return
  if (props.complete && matchesCombo(event, ["Ctrl+Space", "Ctrl+I"])) {
    event.preventDefault()
    closedFor.value = null
    ask(line.value, true)
    return
  }
  if (event.key === "Tab" && !event.shiftKey && open.value && suggestion.value === null) {
    // A picked completion the ghost cannot show (it rewrites the middle of the line) is taken by Tab all the same.
    event.preventDefault()
    choose(picked.value)
    return
  }
  if (event.key === "Enter") {
    event.preventDefault()
    submit()
  } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    event.preventDefault()
    const down = event.key === "ArrowDown"
    if (open.value) {
      // The list stacks upward from the line (the first is nearest it): ↑ goes away from the line.
      const n = options.value.length
      picked.value = (picked.value + (down ? -1 : 1) + n) % n
    } else walk(down ? -1 : 1)
  } else if (event.key === "Escape" && (open.value || finder.pending.value)) {
    // Also while completions are still on their way: they would open the list after the Escape.
    event.preventDefault()
    closedFor.value = line.value
  }
}

function submit() {
  const text = line.value.trim()
  if (!text || props.disabled) return
  emit("submit", text)
  history.value = [text, ...history.value.filter((h) => h !== text)].slice(0, props.historySize)
  at = -1
  line.value = ""
  options.value = []
}

/* ── right-click: the field's own menu (undo, copy, paste, clear…), plus the console's recent commands ── */
const menu = computed<ContextMenuItemDef[]>(() => {
  if (props.disabled) return []
  const recent = history.value.slice(0, 8)
  return [
    {
      label: labels.value.recent,
      icon: "lucide:history",
      separatorBefore: true,
      disabled: !recent.length,
      children: recent.map((cmd) => ({
        label: cmd,
        onSelect: () => {
          line.value = cmd
          void nextTick(() => field.value?.focus())
        },
      })),
    },
    { label: labels.value.clearHistory, icon: "lucide:trash-2", danger: true, disabled: !history.value.length, onSelect: () => (history.value = []) },
  ]
})

defineExpose({ focus: () => field.value?.focus() })
const ui = useUi<ConsoleInputPart>(
  "consoleInput",
  () => ({
    root: "relative",
    completions: `absolute inset-x-0 bottom-full z-10 mb-1 flex max-h-56 list-none flex-col-reverse overflow-y-auto p-1 font-mono ${POPOVER_PANEL}`,
    option: `cursor-pointer truncate text-sm ${OPTION_ITEM}`,
    input: "font-mono",
    prompt: "select-none font-mono text-brand",
    send: "shrink-0 text-muted hover:text-ink",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-console-input data-part="root" @contextmenu="forwardContextMenu">
      <div class="contents">
        <!-- The completions, above the line as a game console shows them; the picked one is also the ghost in the line. -->
        <Transition
          enter-active-class="transition-[opacity,translate] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
          enter-from-class="opacity-0 translate-y-1"
          leave-active-class="transition-opacity duration-[var(--duration-fast)] motion-reduce:transition-none"
          leave-to-class="opacity-0"
        >
          <ul
            v-if="open"
            :id="`${uid}-list`"
            role="listbox"
            :aria-label="labels.completions.replace('{n}', String(options.length))"
            :class="ui.completions"
            data-part="completions"
          >
            <li
              v-for="(o, i) in options"
              :id="`${uid}-opt-${i}`"
              :key="o.line"
              role="option"
              :aria-selected="i === picked ? 'true' : 'false'"
              :class="[ui.option, i === picked ? 'bg-brand-soft text-ink' : '']"
              data-part="option"
              :data-highlighted="i === picked ? '' : undefined"
              @pointerdown.prevent="choose(i)"
              @pointermove="picked = i"
            >
              <span class="flex min-w-0 items-center gap-2">
                <LpIcon v-if="o.icon" :name="o.icon" :size="14" class="shrink-0 text-muted" />
                <span class="truncate">{{ o.label ?? o.line }}</span>
                <span v-if="o.detail" class="ms-auto shrink-0 truncate ps-3 text-xs text-muted" data-part="detail">{{ o.detail }}</span>
              </span>
            </li>
          </ul>
        </Transition>
        <LpGhostInput
          ref="field"
          v-model="line"
          :suggestion="suggestion"
          :stream="0"
          arrow="all"
          :placeholder="labels.placeholder"
          :disabled="disabled"
          :aria-label="labels.input"
          role="combobox"
          :aria-expanded="open ? 'true' : 'false'"
          :aria-controls="open ? `${uid}-list` : undefined"
          :aria-activedescendant="open ? `${uid}-opt-${picked}` : undefined"
          aria-autocomplete="list"
          :class="ui.input"
          data-part="input"
          enterkeyhint="send"
          spellcheck="false"
          autocapitalize="off"
          @keydown="onKeydown"
          :menu-items="menu"
          @accept="options = []"
        >
          <template #leading><span :class="ui.prompt" aria-hidden="true" data-part="prompt">{{ prompt }}</span></template>
          <template #trailing>
            <LpButton
              variant="ghost" size="xs" square
              :class="ui.send"
              data-part="send"
              :aria-label="labels.send"
              :disabled="disabled || !line.trim()"
              @click="submit"
            >
              <LpIcon name="lucide:corner-down-left" :size="15" />
            </LpButton>
          </template>
        </LpGhostInput>
        <LpLiveRegion :text="status.text" />
      </div>
  </div>
</template>
