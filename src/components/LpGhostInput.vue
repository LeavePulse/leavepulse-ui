<script lang="ts">
// Attributes go to the LpInput inside (label, hint, size, icon, aria-*…).
export default { inheritAttrs: false }

/**
 * The ghost input's parts, for its `ui` prop, `lpConfig({ ui: { ghostInput } })` and `[data-part]` CSS:
 * its own, plus LpInput's (root, input, …), which go on to the field inside.
 */
export type GhostInputPart = "host" | "overlay" | "ghost" | "word" | InputPart

/** Wording of LpGhostInput. `{text}` is the suggested rest. */
export type GhostInputLabels = {
  /** Read out when a suggestion appears. */
  suggestion: string
}

/**
 * What the app suggests for the text so far: the rest to add after it, or the
 * whole line (it is cut to what follows the text). Nothing, or an empty string,
 * suggests nothing. The signal aborts when the text changes before it answers.
 */
export type GhostSuggest = (text: string, signal: AbortSignal) => string | null | undefined | Promise<string | null | undefined>
</script>

<script setup lang="ts">
/*
 * A field that offers the rest of the line as you type, greyed after the
 * caret: a search that knows the common queries, a commit message, a
 * command, a prompt to an assistant.
 *
 *   <LpGhostInput v-model="query" :suggest="complete" label="Search" />
 *
 * - `suggest(text, signal)` returns the rest (or the whole line) by itself
 *   or from a server; it is asked `debounce` ms (500 by default) after typing
 *   stops, once the text is `minChars` long, and an answer for text that has
 *   since changed is dropped.
 * - The answer does not land in one block: it streams in word by word,
 *   `stream` ms apart (45 by default, 0 shows it whole), each word fading in
 *   where it will stay, the way a model writes. Under reduced motion it is
 *   there at once.
 * - Tab takes the whole suggestion (the words still on their way too); →
 *   at the end of the line takes the next word of it (`arrow="all"`: all of
 *   it, as a shell does), Ctrl+→ (⌥→ on a Mac) always one word; pressing any
 *   grey word takes everything up to and including that word. Escape
 *   dismisses it until the text changes. Typing the suggestion's own next
 *   letters keeps it, shortened.
 * - Shown only with the caret at the end and nothing selected. A screen
 *   reader hears the suggestion once, with how to take it.
 * - Everything else is LpInput's: `label`, `hint`, `size`, `icon`, `clearable`,
 *   and its slots (`#leading`, `#trailing`, `#prefix`, `#suffix`).
 * - `suggestion` instead of `suggest`: the parent decides what is offered
 *   (the one picked in a list it shows, as a console's completions), and the
 *   field draws it, takes it on Tab or →, and announces it as with `suggest`.
 */
import LpLiveRegion from "./LpLiveRegion.vue"
import { useAsyncTask } from "../composables/useAsyncTask"
import { matchesCombo } from "../composables/useHotkeys"
import { useResizeObserver } from "../composables/useResizeObserver"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { prefersReducedMotion } from "../composables/easing"
import { splitText } from "./textSplit"
import { useLabels } from "../composables/useLpConfig"
import { nodeWindow } from "../composables/useView"
import LpInput, { type InputPart } from "./LpInput.vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus, useMenuItems } from "./menuItems"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    /** Asked for a suggestion as the text changes. */
    suggest?: GhostSuggest
    /**
     * The suggestion, given by the parent instead of asked for: the whole
     * line or the rest after the text. `undefined` leaves it to `suggest`.
     */
    suggestion?: string | null
    /** Milliseconds of quiet before asking: 150..1500. Short reads as the field finishing your words; long, as an offer once you pause. */
    debounce?: number
    /** Milliseconds between one suggested word and the next: 0..150. 0 shows the suggestion whole. */
    stream?: number
    /** What → at the end takes: the next `word` of the suggestion, or `all` of it (a shell's habit). */
    arrow?: "word" | "all"
    /** Characters typed before asking. */
    minChars?: number
    labels?: Partial<GhostInputLabels>
    // The field's own, handed to LpInput.
    label?: string
    hint?: string
    error?: string
    placeholder?: string
    size?: "sm" | "md" | "lg"
    icon?: string
    invalid?: boolean
    disabled?: boolean
    required?: boolean
    /**
     * Class overrides per part: host (the wrapper round the field), overlay
     * (the layer the suggestion is drawn on, over the field's text), ghost (the
     * suggested rest), word (one word of it, clickable). LpInput's own parts
     * (root, input, prefix, …) are handed to the field inside.
     */
    ui?: UiOverrides<GhostInputPart>
    /** The app's own items in the right-click menu, below the field's (LpInput's, with "Accept suggestion" while one shows). */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { debounce: 500, stream: 45, arrow: "word", minChars: 1 },
)

const model = defineModel<string>({ default: "" })
const emit = defineEmits<{
  /** A suggestion (or a word of it) was taken. */
  (e: "accept", taken: string): void
}>()

const labels = useLabels<GhostInputLabels>("ghostInput", { suggestion: "Suggestion: {text}. Press Tab to accept." }, () => props.labels)

const field = ref<InstanceType<typeof LpInput> | null>(null)

const ui = useUi<"host" | "overlay" | "ghost" | "word">(
  "ghostInput",
  () => ({
    host: "relative",
    overlay: "pointer-events-none absolute overflow-hidden whitespace-pre",
    ghost: "text-muted/70",
    word: "pointer-events-auto cursor-pointer rounded-[3px] transition-colors duration-(--duration-fast) hover:bg-brand-soft hover:text-ink animate-[fade-in_var(--duration-fast)_var(--ease-emphasized)] motion-reduce:animate-none",
  }),
  () => props.ui,
)
const input = computed(() => (field.value?.input as HTMLInputElement | null | undefined) ?? null)
const host = ref<HTMLElement | null>(null)

/* The suggested rest, for the text it was asked for. */
const ghost = ref("")
const ghostFor = ref("")
const dismissedFor = ref<string | null>(null)
const atEnd = ref(true)

const rest = computed(() => {
  if (!ghost.value || dismissedFor.value === model.value || !atEnd.value) return ""
  // Typed into the suggestion: keep what is left of it.
  if (model.value.startsWith(ghostFor.value)) {
    const typed = model.value.slice(ghostFor.value.length)
    return ghost.value.startsWith(typed) ? ghost.value.slice(typed.length) : ""
  }
  return ""
})

/* Asking: debounced, the earlier request aborted, a stale answer dropped (the kit's useAsyncTask). */
const asker = useAsyncTask<string>()
/* Controlled: the parent's suggestion, cut to what follows the text. */
const controlled = computed(() => props.suggestion !== undefined)
watch(
  [() => props.suggestion, model],
  ([given, text]) => {
    if (!controlled.value) return
    const answer = given ?? ""
    ghost.value = answer.toLowerCase().startsWith(text.toLowerCase()) ? answer.slice(text.length) : ""
    ghostFor.value = text
  },
  { immediate: true },
)

watch(model, (text) => {
  if (dismissedFor.value !== null && dismissedFor.value !== text) dismissedFor.value = null
  const suggest = props.suggest
  if (controlled.value || !suggest) return
  asker.cancel()
  if (text.length < props.minChars) {
    ghost.value = ""
    return
  }
  if (rest.value) return // still inside the last suggestion
  asker.run(async (signal) => (await suggest(text, signal)) ?? "", {
    delay: props.debounce,
    apply: (answer) => {
      if (text !== model.value) return
      ghost.value = answer.toLowerCase().startsWith(text.toLowerCase()) ? answer.slice(text.length) : answer
      ghostFor.value = text
    },
    // A failed suggestion is no suggestion.
  })
})

/*
 * Streaming: the suggestion is revealed a word at a time. `shownWords` counts
 * the words out so far; a new suggestion starts again from none.
 */
const wordEnds = computed(() => {
  const ends: number[] = []
  for (const m of ghost.value.matchAll(/\s*\S+/g)) ends.push(m.index + m[0].length)
  return ends
})
const shownWords = ref(0)
let streamTimer: ReturnType<typeof setInterval> | undefined
function stopStream() {
  clearInterval(streamTimer)
  streamTimer = undefined
}
// The whole line suggested: typing through it (which moves text from `ghost` to the line) does not restart it.
watch(() => ghostFor.value + ghost.value, () => {
  stopStream()
  const total = wordEnds.value.length
  if (!props.stream || props.stream <= 0 || prefersReducedMotion() || total <= 1) {
    shownWords.value = total
    return
  }
  shownWords.value = 1
  streamTimer = setInterval(() => {
    shownWords.value++
    if (shownWords.value >= wordEnds.value.length) stopStream()
  }, props.stream)
})
onBeforeUnmount(stopStream)

/* How far into `ghost` the user has typed through it. */
const typedInto = computed(() => (rest.value ? ghost.value.length - rest.value.length : 0))

/* The grey words on screen: what has streamed in and is not typed yet, each with where it ends in `rest`. */
const shownWordsList = computed(() => {
  if (!rest.value) return []
  const end = Math.max(0, (wordEnds.value[shownWords.value - 1] ?? ghost.value.length) - typedInto.value)
  const shown = rest.value.slice(0, end)
  let at = 0
  return splitText(shown, "word").map((piece) => {
    at += piece.text.length
    // Keyed by where the word ends in the whole suggestion: typing through it keeps the words that stay.
    return { ...piece, key: `${piece.kind}:${at + typedInto.value}`, upTo: at }
  })
})

function take(part: string) {
  if (!part) return
  model.value += part
  emit("accept", part)
  void nextTick(() => {
    const el = input.value
    if (el) el.setSelectionRange(el.value.length, el.value.length)
    trackCaret()
  })
}

/* The next word of the suggestion: up to the end of the word after any leading spaces. */
function nextWord(text: string) {
  return text.match(/^\s*\S+/)?.[0] ?? text
}

function onKeydown(event: KeyboardEvent) {
  if (!rest.value || event.isComposing) return
  if (matchesCombo(event, "Tab")) {
    event.preventDefault()
    take(rest.value)
  } else if (matchesCombo(event, ["Ctrl+ArrowRight", "Alt+ArrowRight"]) && !event.metaKey) {
    // Ctrl+→, or a Mac's Alt+→, takes a word; Cmd+→ goes to the line's end and stays the browser's.
    event.preventDefault()
    take(nextWord(rest.value))
  } else if (matchesCombo(event, "ArrowRight")) {
    event.preventDefault()
    take(props.arrow === "all" ? rest.value : nextWord(rest.value))
  } else if (event.key === "Escape") {
    event.preventDefault()
    event.stopPropagation()
    dismissedFor.value = model.value
  }
}

/* Where the ghost is drawn: right over the input's own text box. */
const box = ref({ left: 0, top: 0, width: 0, height: 0, padStart: 0, scroll: 0, font: "", letterSpacing: "" })
function trackCaret() {
  const el = input.value
  if (!el) return
  atEnd.value = el.selectionStart === el.value.length && el.selectionEnd === el.value.length
  measure()
}
function measure() {
  const el = input.value
  const wrap = host.value
  if (!el || !wrap) return
  const style = nodeWindow(el).getComputedStyle(el)
  const a = el.getBoundingClientRect()
  const b = wrap.getBoundingClientRect()
  box.value = {
    left: a.left - b.left,
    top: a.top - b.top,
    width: a.width,
    height: a.height,
    padStart: parseFloat(style.paddingInlineStart) || 0,
    scroll: el.scrollLeft,
    font: style.font,
    letterSpacing: style.letterSpacing,
  }
}
useResizeObserver(input, measure)
onMounted(() => {
  void nextTick(measure)
  const el = input.value
  if (!el) return
  for (const type of ["keyup", "click", "select", "focus", "scroll"]) el.addEventListener(type, trackCaret)
  el.ownerDocument.addEventListener("selectionchange", trackCaret)
})
onBeforeUnmount(() => {
  input.value?.ownerDocument.removeEventListener("selectionchange", trackCaret)
})
watch(model, () => void nextTick(trackCaret))

defineExpose({
  focus: () => input.value?.focus(),
  /** The <input> itself, for a caret position or a selection. */
  input,
  /** Whether a suggestion is showing (Tab would take it). */
  showing: computed(() => !!rest.value),
})

// "Accept suggestion" in the right-click menu, as Tab.
const shared = useMenuItems()
const menuList = computed(() =>
  joinMenus(
    rest.value ? [{ label: shared.labels.value.acceptSuggestion, icon: "lucide:sparkles", shortcut: "Tab", disabled: props.disabled, onSelect: () => take(rest.value) }] : [],
    props.menuItems,
  ),
)

const announced = computed(() => (rest.value ? labels.value.suggestion.replace("{text}", model.value + rest.value) : ""))
</script>

<template>
  <div ref="host" :class="ui.host" data-lp-ghost-input data-part="host">
    <LpInput
      ref="field"
      v-model="model"
      v-bind="$attrs"
      :ui="props.ui"
      :label="label"
      :hint="hint"
      :error="error"
      :placeholder="placeholder"
      :size="size"
      :icon="icon"
      :invalid="invalid"
      :disabled="disabled"
      :required="required"
      autocomplete="off"
      :menu-items="menuList"
      @keydown="onKeydown"
    >
      <template v-for="(_, name) in $slots" #[name]="scope"><slot :name="name" v-bind="scope ?? {}" /></template>
    </LpInput>
    <div
      :class="ui.overlay"
      data-part="overlay"
      :style="{
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${box.width}px`,
        height: `${box.height}px`,
        paddingInlineStart: `${box.padStart}px`,
        font: box.font,
        letterSpacing: box.letterSpacing,
        lineHeight: `${box.height}px`,
      }"
      aria-hidden="true"
    >
      <span class="inline-block" :style="{ translate: `${-box.scroll}px 0` }">
        <span class="invisible">{{ model }}</span><span
          v-if="rest"
          :key="ghostFor"
          :class="ui.ghost"
          data-lp-ghost
          data-part="ghost"
        ><template v-for="piece in shownWordsList" :key="piece.key"
          ><template v-if="piece.kind === 'space'">{{ piece.text }}</template
          ><span
            v-else
            :class="ui.word"
            data-lp-ghost-word
            data-part="word"
            @mousedown.prevent
            @click="take(rest.slice(0, piece.upTo))"
          >{{ piece.text }}</span
        ></template></span>
      </span>
    </div>
    <LpLiveRegion :text="announced" />
  </div>
</template>
