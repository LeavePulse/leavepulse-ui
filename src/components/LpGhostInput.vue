<script lang="ts">
// Attributes go to the LpInput inside (label, hint, size, icon, aria-*…).
export default { inheritAttrs: false }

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
 *   or from a server; it is asked `debounce` ms after typing stops, once the
 *   text is `minChars` long, and an answer for text that has since changed
 *   is dropped.
 * - Tab or → at the end of the line takes the whole suggestion, Ctrl+→ (⌥→
 *   on a Mac) the next word of it; Escape dismisses it until the text
 *   changes. Typing the suggestion's own next letters keeps it, shortened.
 * - Shown only with the caret at the end and nothing selected. A screen
 *   reader hears the suggestion once, with how to take it.
 * - Everything else is LpInput's: `label`, `hint`, `size`, `icon`, `clearable`,
 *   and its slots (`#leading`, `#trailing`, `#prefix`, `#suffix`).
 * - `suggestion` instead of `suggest`: the parent decides what is offered
 *   (the one picked in a list it shows, as a console's completions), and the
 *   field draws it, takes it on Tab or →, and announces it as with `suggest`.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { nodeWindow } from "../composables/useView"
import LpInput from "./LpInput.vue"

const props = withDefaults(
  defineProps<{
    /** Asked for a suggestion as the text changes. */
    suggest?: GhostSuggest
    /**
     * The suggestion, given by the parent instead of asked for: the whole
     * line or the rest after the text. `undefined` leaves it to `suggest`.
     */
    suggestion?: string | null
    /** Milliseconds of quiet before asking. */
    debounce?: number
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
  }>(),
  { debounce: 200, minChars: 1 },
)

const model = defineModel<string>({ default: "" })
const emit = defineEmits<{
  /** A suggestion (or a word of it) was taken. */
  (e: "accept", taken: string): void
}>()

const labels = useLabels<GhostInputLabels>("ghostInput", { suggestion: "Suggestion: {text}. Press Tab to accept." }, () => props.labels)

const field = ref<InstanceType<typeof LpInput> | null>(null)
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

let timer = 0
let pending: AbortController | null = null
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
  if (controlled.value || !props.suggest) return
  window.clearTimeout(timer)
  pending?.abort()
  if (text.length < props.minChars) {
    ghost.value = ""
    return
  }
  if (rest.value) return // still inside the last suggestion
  timer = window.setTimeout(() => ask(text), props.debounce)
})

async function ask(text: string) {
  if (!props.suggest) return
  const controller = new AbortController()
  pending = controller
  try {
    let answer = (await props.suggest(text, controller.signal)) ?? ""
    if (controller.signal.aborted || text !== model.value) return
    if (answer.toLowerCase().startsWith(text.toLowerCase())) answer = answer.slice(text.length)
    ghost.value = answer
    ghostFor.value = text
  } catch {
    // A failed suggestion is no suggestion.
  }
}
onBeforeUnmount(() => {
  window.clearTimeout(timer)
  pending?.abort()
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
  if (event.key === "Tab" && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey) {
    event.preventDefault()
    take(rest.value)
  } else if (event.key === "ArrowRight" && (event.ctrlKey || event.altKey)) {
    event.preventDefault()
    take(nextWord(rest.value))
  } else if (event.key === "ArrowRight" && !event.shiftKey && !event.metaKey) {
    event.preventDefault()
    take(rest.value)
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
let observer: ResizeObserver | null = null
onMounted(() => {
  void nextTick(measure)
  const el = input.value
  if (!el) return
  for (const type of ["keyup", "click", "select", "focus", "scroll"]) el.addEventListener(type, trackCaret)
  el.ownerDocument.addEventListener("selectionchange", trackCaret)
  const Observer = nodeWindow(el).ResizeObserver
  if (Observer) {
    observer = new Observer(measure)
    observer.observe(el)
  }
})
onBeforeUnmount(() => {
  observer?.disconnect()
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

const announced = computed(() => (rest.value ? labels.value.suggestion.replace("{text}", model.value + rest.value) : ""))
</script>

<template>
  <div ref="host" class="relative" data-lp-ghost-input>
    <LpInput
      ref="field"
      v-model="model"
      v-bind="$attrs"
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
      @keydown="onKeydown"
    >
      <template v-for="(_, name) in $slots" #[name]="scope"><slot :name="name" v-bind="scope ?? {}" /></template>
    </LpInput>
    <div
      class="pointer-events-none absolute overflow-hidden whitespace-pre"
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
          class="text-muted/70 animate-[fade-in_var(--duration-fast)_var(--ease-emphasized)] motion-reduce:animate-none"
          data-lp-ghost
        >{{ rest }}</span>
      </span>
    </div>
    <span class="sr-only" role="status" aria-live="polite">{{ announced }}</span>
  </div>
</template>
