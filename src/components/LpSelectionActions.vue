<script lang="ts">
// Attributes and the consumer's class go to the host element (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpSelectionActions. `{keys}` is the shortcut. */
export type SelectionActionsLabels = {
  /** The pill's name for assistive tech. */
  actions: string
  explain: string
  improve: string
  shorten: string
  /** The chevron that shows the rest of the actions. */
  more: string
  /** Shown (shining) while an action works. */
  thinking: string
  /** Read out when the new words are in place. */
  rewritten: string
  /** Read out when an action failed. */
  failed: string
  /** The note's close button. */
  close: string
  /** Copy, in the right-click menu. */
  copy: string
  /** Read out when the pill appears. */
  hint: string
}

/** The pill's parts, for its `ui` prop and `[data-part]` CSS. */
export type SelectionActionsPart = "host" | "pill" | "action" | "note"

/** One action in the pill. */
export interface SelectionAction {
  id: string
  label: string
  /** iconify name. */
  icon?: string
  /**
   * Works on the selected text. A string (or a promise of one) is the new
   * text: the pill thinks while it waits and the words arrive in place of the
   * selection. Nothing leaves the text as it was. The signal aborts on Escape.
   */
  run?: (text: string, signal: AbortSignal) => string | null | undefined | Promise<string | null | undefined>
  /** Open the pill into a note instead of replacing the text; what `run` returns is written in it. */
  note?: boolean
  disabled?: boolean
}

/** What the `action` event carries. */
export interface SelectionActionEvent {
  action: SelectionAction
  /** The selected text. */
  text: string
  /** Where it starts and ends: offsets in the field's value, or in the host's text. */
  from: number
  to: number
  /** The text field the selection is in (a textarea or input inside the host); none for selected page text. */
  field?: HTMLTextAreaElement | HTMLInputElement
  /** Hand the new text (or a promise of it) back: it replaces the selection, as a `run` would. */
  replace: (next: string | Promise<string | null | undefined>) => void
  /** Open the pill into the note (the `#note` slot) instead. */
  openNote: () => void
}

/** What the `replace` event carries: the text that went and the text that came, by offset in the host's text. */
export interface SelectionReplaceEvent {
  action: SelectionAction
  before: string
  after: string
  from: number
  to: number
  /** The text field whose value changed, when the selection was in one. */
  field?: HTMLTextAreaElement | HTMLInputElement
}
</script>

<script setup lang="ts">
/*
 * AI actions on selected text: select a phrase and a small pill appears under
 * it (above it when there is no room below) with what can be done to it,
 * Explain, Improve, and more behind a chevron.
 *
 *   <LpSelectionActions :actions="actions"><p>{{ copy }}</p></LpSelectionActions>
 *   <LpSelectionActions v-model:text="draft" :actions="actions" />
 *
 * - An action whose `run` (or the `action` event's `replace`) returns new text
 *   puts the pill into a thinking state for at least `think` ms (900), then the
 *   new words arrive word by word out of a blur in place of the selection
 *   (LpTextReveal, `stagger` ms apart), and `replace` reports the change.
 * - A `note` action opens the pill into a note: the `#note` slot, or what
 *   `run` returned, written in the same way.
 * - With `v-model:text` the component draws the text and writes the change
 *   back into the model. Otherwise it changes the slot's DOM in place, so slot
 *   text Vue keeps re-rendering should use `v-model:text` instead.
 * - Keyboard: `shortcut` (Alt+Enter) takes focus from the selection into the
 *   pill; ← → move between actions, Enter or Space runs one, Escape closes the
 *   pill (aborting an action at work) and gives focus and the selection back.
 * - Right-click on the selection (Shift+F10): the same actions, and Copy.
 * - Text fields inside the host (LpTextarea, LpInput, any textarea or text
 *   input) work too: the pill sits at the selected words, measured from a
 *   mirror of the field, and the new text replaces just that fragment as
 *   typing would (on the field's undo stack, with an `input` event, so its
 *   v-model hears it), left selected. The events carry `from`, `to` and the
 *   `field`, so an app can also do the replacing itself.
 * - The pill is placed with floating-ui and grows into its new shape (more
 *   actions, the note) with the kit's medium duration; under reduced motion
 *   everything lands at once.
 */
import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useAnnounce } from "../composables/useAnnounce"
import { matchesCombo } from "../composables/useHotkeys"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useResizeObserver } from "../composables/useResizeObserver"
import { useRovingFocus } from "../composables/useRovingFocus"
import { useUi, type UiOverrides } from "../composables/useUi"
import { isHTMLElement, nodeWindow, usePortalTarget } from "../composables/useView"
import { useSound } from "../sound/useSound"
import { fieldSelectionOf, fieldSelectionRect, isTextField, replaceInField, type FieldSelection } from "./fieldSelection"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import LpLoader from "./LpLoader.vue"
import LpShinyText from "./LpShinyText.vue"
import LpTextReveal from "./LpTextReveal.vue"

const props = withDefaults(
  defineProps<{
    /** The actions, in order. Defaults to Explain (a note), Improve and Shorten, which only emit `action`. */
    actions?: SelectionAction[]
    /** How many actions show before the chevron: 1..6. */
    visible?: number
    /** Least ms of thinking before new words arrive: 300..2000. A rewrite faster than that reads as nothing happened. */
    think?: number
    /** Ms between one arriving word and the next: 0..150. */
    stagger?: number
    /** The chord that takes focus from the selection into the pill. */
    shortcut?: string
    /** Where the pill prefers to sit; it flips when there is no room. */
    placement?: "bottom" | "top"
    /** No pill. */
    disabled?: boolean
    /** Element the host renders as. */
    as?: string
    labels?: Partial<SelectionActionsLabels>
    /** Classes for the parts: host, pill, action, note. */
    ui?: UiOverrides<SelectionActionsPart>
  }>(),
  { visible: 2, think: 900, stagger: 60, shortcut: "Alt+Enter", placement: "bottom", as: "div" },
)

/** The text, when the component draws it; leave unbound to act on the slot. */
const model = defineModel<string>("text")

const emit = defineEmits<{
  /** An action was chosen. */
  (e: "action", payload: SelectionActionEvent): void
  /** New text took the selection's place. */
  (e: "replace", payload: SelectionReplaceEvent): void
}>()

const labels = useLabels<SelectionActionsLabels>(
  "selectionActions",
  {
    actions: "Actions for the selection",
    explain: "Explain",
    improve: "Improve",
    shorten: "Shorten",
    more: "More actions",
    thinking: "Thinking…",
    rewritten: "Rewritten",
    failed: "That didn't work",
    close: "Close",
    copy: "Copy",
    hint: "Actions for the selection: press {keys}",
  },
  () => props.labels,
)

const { class: hostClass, attrs } = useMergedAttrs(() => (model.value !== undefined ? "whitespace-pre-wrap outline-none" : "outline-none"))
const ui = useUi<SelectionActionsPart>(
  "selectionActions",
  () => ({
    host: "",
    pill: "rounded-pill border border-line bg-surface-overlay shadow-panel backdrop-blur",
    action: "",
    note: "",
  }),
  () => props.ui,
)

const allActions = computed<SelectionAction[]>(
  () =>
    props.actions ?? [
      { id: "explain", label: labels.value.explain, icon: "lucide:message-circle", note: true },
      { id: "improve", label: labels.value.improve, icon: "lucide:lightbulb" },
      { id: "shorten", label: labels.value.shorten, icon: "lucide:scissors" },
    ],
)
const expanded = ref(false)
const shown = computed(() => (expanded.value ? allActions.value : allActions.value.slice(0, Math.max(1, props.visible))))
const hasMore = computed(() => !expanded.value && allActions.value.length > shown.value.length)

type Phase = "closed" | "actions" | "thinking" | "note"
const phase = ref<Phase>("closed")
const host = ref<HTMLElement | null>(null)
const pill = ref<HTMLElement | null>(null)
const inner = ref<HTMLElement | null>(null)
const side = ref<"top" | "bottom">("bottom")
const portalTo = usePortalTarget()
const announce = useAnnounce()
const sound = useSound()

/* The selection the pill is for, kept while focus is in the pill or an action works. */
let saved: Range | null = null
/* The same for a selection inside a text field: offsets in its value. */
let savedField: FieldSelection | null = null
let dismissedField: FieldSelection | null = null
const selText = ref("")
let dismissed: Range | null = null
let pointerDown = false
let restoreTo: HTMLElement | null = null
let controller: AbortController | null = null
const current = ref<SelectionAction | null>(null)
const noteText = ref("")

function doc() {
  return host.value?.ownerDocument ?? null
}
function focusInPill() {
  const d = doc()
  return !!pill.value && !!d && pill.value.contains(d.activeElement)
}
function sameRange(a: Range | null, b: Range | null) {
  if (!a || !b) return false
  return a.compareBoundaryPoints(Range.START_TO_START, b) === 0 && a.compareBoundaryPoints(Range.END_TO_END, b) === 0
}

/* The selection inside the host, if there is a usable one. */
function hostSelection(): Range | null {
  const el = host.value
  const sel = doc()?.getSelection()
  if (!el || !sel || sel.rangeCount === 0 || sel.isCollapsed) return null
  const range = sel.getRangeAt(0)
  if (!el.contains(range.commonAncestorContainer) || !range.toString().trim()) return null
  return range
}

/* A selection inside a text field in the host, if there is a usable one. */
function fieldSelection(): FieldSelection | null {
  const active = doc()?.activeElement
  if (!isTextField(active) || !host.value?.contains(active)) return null
  return fieldSelectionOf(active)
}
const sameField = (a: FieldSelection | null, b: FieldSelection | null) => !!a && !!b && a.field === b.field && a.from === b.from && a.to === b.to

/* Safari drops the page's selection when its menu takes the focus: the menu is about that text, so it stays. */
let menuOpen = false
function onMenuOpen(open: boolean) {
  menuOpen = open
  if (open || phase.value !== "actions" || !saved || hostSelection()) return
  const selection = doc()?.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(saved)
}

function readSelection() {
  if (props.disabled || phase.value === "thinking" || phase.value === "note" || focusInPill() || rewrite.value) return
  const inField = fieldSelection()
  if (inField) {
    if (pointerDown || sameField(inField, dismissedField)) return
    dismissedField = null
    saved = null
    savedField = inField
    selText.value = inField.text
    place?.()
    if (phase.value !== "actions") {
      expanded.value = false
      phase.value = "actions"
      announce.say(labels.value.hint.replace("{keys}", props.shortcut))
    }
    return
  }
  const active = doc()?.activeElement
  if (isTextField(active) && host.value?.contains(active)) {
    dismissedField = null
    if (phase.value === "actions") close()
    return
  }
  const range = hostSelection()
  if (!range) {
    if (menuOpen) return
    dismissed = null
    if (phase.value === "actions") close()
    return
  }
  if (pointerDown) return
  if (sameRange(range, dismissed)) return
  dismissed = null
  savedField = null
  saved = range.cloneRange()
  selText.value = range.toString()
  place?.()
  if (phase.value !== "actions") {
    expanded.value = false
    phase.value = "actions"
    announce.say(labels.value.hint.replace("{keys}", props.shortcut))
  }
}

function close() {
  phase.value = "closed"
  current.value = null
}

/* Escape: stop, close, and hand focus and the selection back. */
function dismiss() {
  controller?.abort()
  controller = null
  const range = saved
  const inField = savedField
  close()
  dismissed = range
  dismissedField = inField
  const target = restoreTo
  restoreTo = null
  if (target?.isConnected) target.focus({ preventScroll: true })
  if (inField?.field.isConnected) {
    inField.field.focus({ preventScroll: true })
    inField.field.setSelectionRange(inField.from, inField.to)
  }
  if (range && range.startContainer.isConnected) {
    const sel = doc()?.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(range)
  }
}

/* Into the pill from the selection (the shortcut). */
function enterPill() {
  const d = doc()
  if (!d) return
  if (phase.value === "closed") {
    dismissed = null
    readSelection()
  }
  if (phase.value === "closed") return
  const active = d.activeElement
  if (isHTMLElement(active) && active !== d.body) restoreTo = active
  else if (host.value) {
    // A paragraph cannot take focus back by itself; it can, programmatically, with tabindex -1.
    if (!host.value.hasAttribute("tabindex")) host.value.setAttribute("tabindex", "-1")
    restoreTo = host.value
  }
  void nextTick(() => pill.value?.querySelector<HTMLElement>("[data-roving-id]")?.focus())
}

function onDocKeydown(event: KeyboardEvent) {
  if (props.disabled || event.defaultPrevented) return
  if (matchesCombo(event, props.shortcut) && !focusInPill() && (fieldSelection() || hostSelection())) {
    event.preventDefault()
    enterPill()
  } else if (event.key === "Escape" && phase.value === "actions" && !focusInPill()) {
    dismiss()
  }
}
function onDocKeyup(event: KeyboardEvent) {
  if (isTextField(event.target)) readSelection()
}
function onPillKeydown(event: KeyboardEvent) {
  if (event.key !== "Escape") return
  event.preventDefault()
  event.stopPropagation()
  dismiss()
}
function onDocPointerdown(event: PointerEvent) {
  const t = event.target as Node
  if (pill.value?.contains(t)) return
  if (host.value?.contains(t)) pointerDown = true
  else if (phase.value === "note") close()
}
function onDocPointerup() {
  if (!pointerDown) return
  pointerDown = false
  // The selection settles after the release.
  setTimeout(readSelection, 0)
}

onMounted(() => {
  const d = doc()
  if (!d) return
  // A field's selection: "selectionchange" is fired at the field itself in newer engines (heard here in
  // capture), "select" by every engine after a selection in a field, and keyup covers Shift+arrows elsewhere.
  d.addEventListener("selectionchange", readSelection, true)
  d.addEventListener("select", readSelection, true)
  d.addEventListener("keyup", onDocKeyup, true)
  d.addEventListener("keydown", onDocKeydown)
  d.addEventListener("pointerdown", onDocPointerdown, true)
  d.addEventListener("pointerup", onDocPointerup, true)
})
onBeforeUnmount(() => {
  const d = doc()
  d?.removeEventListener("selectionchange", readSelection, true)
  d?.removeEventListener("select", readSelection, true)
  d?.removeEventListener("keyup", onDocKeyup, true)
  d?.removeEventListener("keydown", onDocKeydown)
  d?.removeEventListener("pointerdown", onDocPointerdown, true)
  d?.removeEventListener("pointerup", onDocPointerup, true)
  controller?.abort()
  stop?.()
})

/* Placing: floating-ui against the selection's box. */
const virtual = {
  getBoundingClientRect: () =>
    savedField?.field.isConnected
      ? fieldSelectionRect(savedField.field, savedField.from, savedField.to)
      : (saved?.getBoundingClientRect() ?? new DOMRect()),
  get contextElement() {
    return host.value ?? undefined
  },
}
let stop: (() => void) | undefined
/* Re-places the open pill; autoUpdate only hears scrolls and resizes, so a new selection calls it too. */
let place: (() => void) | undefined
watch(pill, (element) => {
  stop?.()
  stop = undefined
  place = undefined
  if (!element) return
  place = () => {
    void computePosition(virtual, element, {
      strategy: "fixed",
      placement: props.placement,
      middleware: [offset(8), flip({ padding: 8 }), shift({ padding: 8 })],
    }).then(({ x, y, placement }) => {
      Object.assign(element.style, { left: `${x}px`, top: `${y}px` })
      side.value = placement.startsWith("top") ? "top" : "bottom"
    })
  }
  stop = autoUpdate(virtual, element, place)
})

/* Growing into a new shape: the pill's box follows its content's measured size. */
const size = ref<{ w: number; h: number } | null>(null)
useResizeObserver(inner, () => {
  const el = inner.value
  // The pill is border-box: its own border goes on top of the content, or the content is clipped by it at the bottom and end.
  const pill = el?.parentElement
  const edge = pill ? (s: CSSStyleDeclaration) => [parseFloat(s.borderLeftWidth) + parseFloat(s.borderRightWidth), parseFloat(s.borderTopWidth) + parseFloat(s.borderBottomWidth)] : null
  const [bx, by] = pill && edge ? edge(nodeWindow(pill).getComputedStyle(pill)) : [0, 0]
  if (el) size.value = { w: el.offsetWidth + (bx || 0), h: el.offsetHeight + (by || 0) }
})
watch(phase, (now) => now === "closed" && (size.value = null))

/* Keys inside: one Tab stop, ← → between actions. */
const MORE = "__more"
const rovingItems = computed(() => [
  ...shown.value.map((a) => ({ id: a.id, label: a.label, disabled: a.disabled })),
  ...(hasMore.value ? [{ id: MORE, label: labels.value.more }] : []),
])
const roving = useRovingFocus(rovingItems, { orientation: "horizontal", onActivate: (id) => pick(id) })

function expand() {
  const first = shown.value.length
  const hadFocus = focusInPill()
  expanded.value = true
  if (hadFocus) void nextTick(() => roving.focus(allActions.value[first]?.id))
}

function pick(id: string) {
  if (id === MORE) return expand()
  void choose(id)
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/* Where a point is, counted in characters of the host's text. */
function offsetIn(node: Node, at: number) {
  const el = host.value
  if (!el) return 0
  const range = el.ownerDocument.createRange()
  range.setStart(el, 0)
  range.setEnd(node, at)
  return range.toString().length
}

async function choose(id: string) {
  const action = allActions.value.find((a) => a.id === id)
  const range = saved?.cloneRange()
  const inField = savedField
  if (!action || action.disabled || (!range && !inField)) return
  const text = selText.value
  let given: string | Promise<string | null | undefined> | null | undefined
  let wantsNote = !!action.note
  const from = inField ? inField.from : range ? offsetIn(range.startContainer, range.startOffset) : 0
  emit("action", { action, text, from, to: from + text.length, field: inField?.field, replace: (next) => (given = next), openNote: () => (wantsNote = true) })
  controller?.abort()
  const mine = new AbortController()
  controller = mine
  const work = action.run ? action.run(text, mine.signal) : given
  current.value = action
  noteText.value = ""
  const hadFocus = focusInPill()
  if (work == null) {
    if (!wantsNote) return finish()
    return openNote(hadFocus)
  }
  phase.value = "thinking"
  if (hadFocus) void nextTick(() => pill.value?.focus())
  let result: string | null | undefined
  try {
    ;[result] = await Promise.all([Promise.resolve(work), wait(props.think)])
  } catch {
    if (mine.signal.aborted) return
    announce.say(labels.value.failed)
    sound.play("error")
    return finish()
  }
  if (mine.signal.aborted) return
  controller = null
  if (wantsNote) {
    noteText.value = result ?? ""
    return openNote(hadFocus)
  }
  if (!result) return finish()
  finish()
  if (inField) rewriteField(inField, result, action)
  else if (range) rewriteRange(range, text, result, action)
}

/* In a field: the new text in place of the old, selected, as typing would put it (no reveal: a field draws its own text). */
function rewriteField(at: FieldSelection, text: string, action: SelectionAction) {
  const { field, from, to } = at
  if (!field.isConnected || field.value.slice(from, to) !== at.text) return
  replaceInField(field, from, to, text)
  const now = { field, from, to: from + text.length, text }
  dismissedField = now
  savedField = null
  emit("replace", { action, before: at.text, after: text, from, to: from + text.length, field })
  announce.say(labels.value.rewritten)
  sound.play("done")
}

/* Done with the pill: closed, focus back where it came from. */
function finish() {
  close()
  dismissed = saved
  dismissedField = savedField
  const target = restoreTo
  restoreTo = null
  if (target?.isConnected && focusInPill()) target.focus({ preventScroll: true })
  else if (target?.isConnected) void nextTick(() => target.focus({ preventScroll: true }))
}

function openNote(hadFocus: boolean) {
  phase.value = "note"
  if (hadFocus) void nextTick(() => pill.value?.querySelector<HTMLElement>("[data-part=note] button, [data-part=note] [tabindex]")?.focus())
}

/* The words on their way in: where they go, and what they replace. */
const rewrite = ref<{ target: HTMLElement | null; text: string; from: number; to: number; before: string; action: SelectionAction } | null>(null)

function rewriteRange(range: Range, before: string, text: string, action: SelectionAction) {
  if (!range.startContainer.isConnected) return
  const from = offsetIn(range.startContainer, range.startOffset)
  const to = from + before.length
  doc()?.getSelection()?.removeAllRanges()
  if (model.value !== undefined) {
    rewrite.value = { target: null, text, from, to, before, action }
    return
  }
  range.deleteContents()
  const span = range.startContainer.ownerDocument!.createElement("span")
  span.setAttribute("data-lp-rewrite", "")
  range.insertNode(span)
  rewrite.value = { target: span, text, from, to, before, action }
}

async function onRevealDone() {
  const r = rewrite.value
  if (!r) return
  if (model.value !== undefined) {
    const now = model.value
    rewrite.value = null
    model.value = now.slice(0, r.from) + r.text + now.slice(r.to)
  } else {
    rewrite.value = null
    await nextTick()
    r.target?.replaceWith(r.target.ownerDocument.createTextNode(r.text))
  }
  saved = null
  emit("replace", { action: r.action, before: r.before, after: r.text, from: r.from, to: r.from + r.text.length })
  announce.say(labels.value.rewritten)
  sound.play("done")
}

function copySelection() {
  const text = selText.value
  if (text) void navigator.clipboard?.writeText(text).catch(() => {})
}

/* Right-click on the selection: the same actions, and Copy. Nothing selected keeps the browser's menu. */
const menu = computed<ContextMenuItemDef[]>(() =>
  phase.value === "actions" && selText.value
    ? [
        ...allActions.value.map((a) => ({ label: a.label, icon: a.icon, disabled: a.disabled, onSelect: () => void choose(a.id) })),
        { label: labels.value.copy, icon: "lucide:copy", shortcut: "Ctrl+C", separatorBefore: true, onSelect: copySelection },
      ]
    : [],
)

defineExpose({
  /** Take focus into the pill, as the shortcut does. */
  focus: enterPill,
  /** Close the pill (aborting an action at work). */
  close: dismiss,
  /** What the pill shows: closed, actions, thinking or note. */
  phase,
})
</script>

<template>
  <LpContextMenu :items="menu" no-hint @update:open="onMenuOpen">
    <component :is="as" ref="host" :class="[hostClass, ui.host]" data-part="host" data-lp-selection-actions v-bind="attrs">
      <template v-if="model !== undefined">
        <template v-if="rewrite">{{ model.slice(0, rewrite.from) }}<LpTextReveal
            :text="rewrite.text"
            :play="true"
            :stagger="stagger"
            data-lp-rewrite
            @done="onRevealDone"
          />{{ model.slice(rewrite.to) }}</template>
        <template v-else>{{ model }}</template>
      </template>
      <slot v-else />
    </component>
  </LpContextMenu>
  <Teleport v-if="rewrite?.target" :to="rewrite.target">
    <LpTextReveal :text="rewrite.text" :play="true" :stagger="stagger" @done="onRevealDone" />
  </Teleport>
  <Teleport :to="portalTo">
    <Transition leave-active-class="animate-[popover-out_120ms_ease] motion-reduce:animate-none">
      <div
        v-if="phase !== 'closed'"
        ref="pill"
        class="fixed left-0 top-0 z-(--z-popover) overflow-hidden outline-none transition-[width,height,border-radius] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none"
        :class="[
          ui.pill,
          phase === 'note' ? 'rounded-card!' : '',
          side === 'top' ? 'animate-[popover-in-up_140ms_var(--ease-emphasized)]' : 'animate-[popover-in_140ms_var(--ease-emphasized)]',
          'motion-reduce:animate-none',
        ]"
        :style="size ? { width: `${size.w}px`, height: `${size.h}px` } : undefined"
        :role="phase === 'actions' ? 'toolbar' : phase === 'note' ? 'dialog' : 'status'"
        :aria-label="phase === 'note' ? current?.label : labels.actions"
        :data-phase="phase"
        :data-side="side"
        data-part="pill"
        data-lp-selection-pill
        tabindex="-1"
        @mousedown="phase !== 'note' && $event.preventDefault()"
        @keydown="onPillKeydown"
      >
        <div ref="inner" class="w-max">
          <div
            v-if="phase === 'actions'"
            :ref="(el) => roving.setContainer(isHTMLElement(el) ? el : null)"
            class="flex items-center gap-0.5 p-1"
            @keydown="roving.onKeydown"
          >
            <button
              v-for="a in shown"
              :key="a.id"
              type="button"
              v-bind="roving.itemProps(a.id)"
              :disabled="a.disabled"
              class="lp-press flex h-8 items-center gap-1.5 rounded-pill px-3 text-sm text-ink transition-colors duration-(--duration-fast) hover:bg-ink/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              :class="ui.action"
              data-part="action"
              @click="pick(a.id)"
            >
              <LpIcon v-if="a.icon" :name="a.icon" :size="15" class="text-muted-strong" />
              {{ a.label }}
            </button>
            <button
              v-if="hasMore"
              type="button"
              v-bind="roving.itemProps(MORE)"
              :aria-label="labels.more"
              class="lp-press grid size-8 place-items-center rounded-full text-muted transition-colors duration-(--duration-fast) hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              data-part="action"
              data-lp-more
              @click="expand"
            >
              <LpIcon name="lucide:chevron-right" :size="16" />
            </button>
          </div>
          <div v-else-if="phase === 'thinking'" class="flex h-10 items-center gap-2 px-4 text-sm" data-lp-thinking>
            <LpLoader variant="dots" size="inline" :delay="0" :min-visible="0" class="text-muted" />
            <LpShinyText tone="ink">{{ labels.thinking }}</LpShinyText>
          </div>
          <div v-else-if="phase === 'note'" class="flex w-72 flex-col gap-2 p-3" :class="ui.note" data-part="note">
            <div class="flex items-center gap-2">
              <LpIcon v-if="current?.icon" :name="current.icon" :size="15" class="text-muted-strong" />
              <span class="flex-1 text-sm font-medium text-ink">{{ current?.label }}</span>
              <button
                type="button"
                :aria-label="labels.close"
                class="lp-press grid size-7 place-items-center rounded-full text-muted hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                @click="dismiss"
              >
                <LpIcon name="lucide:x" :size="14" />
              </button>
            </div>
            <div class="text-sm text-muted-strong">
              <slot name="note" :action="current" :text="selText" :result="noteText" :close="dismiss">
                <LpTextReveal v-if="noteText" :text="noteText" :play="true" :stagger="stagger" />
              </slot>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
  <LpLiveRegion :text="announce.text" />
</template>
