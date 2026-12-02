import { onScopeDispose, toValue, watch, type MaybeRefOrGetter } from "vue"
import { matchesCombo } from "./useHotkeys"

/*
 * Undo and redo for a text field that always work.
 *
 * The browser keeps an undo stack per field, but only for what the user typed:
 * a value the page writes (a suggestion taken with Tab, the clear button, a
 * mask reformatting, a form reset) wipes it, and how it groups keystrokes
 * shifts with every re-render around the field. So Ctrl+Z worked in one field,
 * stepped letter by letter in the next, and did nothing after a clear.
 *
 * This keeps the stack itself:
 * - a step per word as you type, a new one after a pause, on switching between
 *   typing and deleting, when the caret moves elsewhere, and for each paste,
 *   drop or line break;
 * - a value written from outside is a step of its own, so the clear button,
 *   a taken suggestion or a reset can be undone like typing;
 * - Ctrl+Z / Cmd+Z undoes, Ctrl+Shift+Z / Cmd+Shift+Z and Ctrl+Y redo, and so
 *   do the browser's own Undo and Redo (Edit menu, a phone's shake);
 * - a restored value reaches the field as an ordinary `input` event, so
 *   v-model, masks and counters see it as an edit.
 *
 *   const el = ref<HTMLInputElement | null>(null)
 *   useTextHistory(el, { value: () => props.modelValue })
 */

export interface TextHistoryOptions {
  /** The field's value as the component holds it: a change here not typed in the field is a step of its own. */
  value: () => string | null | undefined
  /** Off while false (a read-only or disabled field). */
  enabled?: MaybeRefOrGetter<boolean | undefined>
  /** Steps kept, oldest dropped first. */
  limit?: number
  /**
   * Asked before an undo or redo writes `next` over `current`: false refuses
   * the step and leaves both stacks as they were (an editor whose locked
   * lines the step would rewrite).
   */
  accept?: (next: string, current: string) => boolean
}

interface Snapshot {
  value: string
  start: number
  end: number
}

type Field = HTMLInputElement | HTMLTextAreaElement

/* A pause this long between keystrokes starts a new step. */
const PAUSE_MS = 900

export function useTextHistory(target: MaybeRefOrGetter<Field | null | undefined>, options: TextHistoryOptions) {
  const limit = options.limit ?? 200
  let undo: Snapshot[] = []
  let redo: Snapshot[] = []
  let lastKind: "insert" | "delete" | null = null
  let lastTime = 0
  let lastCaret = -1
  let lastData = ""
  let restoring = false
  /* What the field held after its last edit we saw: a model value equal to it came from typing. */
  let typed: string | null = null

  const on = () => toValue(options.enabled) !== false
  const snap = (el: Field): Snapshot => ({ value: el.value, start: el.selectionStart ?? el.value.length, end: el.selectionEnd ?? el.value.length })

  function push(state: Snapshot) {
    const top = undo[undo.length - 1]
    if (top && top.value === state.value) return
    undo.push(state)
    if (undo.length > limit) undo.shift()
    redo = []
  }

  function onBeforeInput(event: Event) {
    const el = event.currentTarget as Field
    const e = event as InputEvent
    if (!on()) return
    if (e.inputType === "historyUndo" || e.inputType === "historyRedo") {
      event.preventDefault()
      step(el, e.inputType === "historyUndo" ? "undo" : "redo")
      return
    }
    // A filter that refused the edit (LpInput's `allow`) left nothing to step back from.
    if (restoring || e.isComposing || event.defaultPrevented) return
    const kind = e.inputType.startsWith("delete") ? "delete" : "insert"
    const now = Date.now()
    const caret = el.selectionStart ?? -1
    const own = /Paste|Drop|LineBreak|Paragraph|Replacement|Transpose/.test(e.inputType)
    // A word ends at a space: the next letter after one starts a new step.
    const wordStart = kind === "insert" && !!e.data && /\S/.test(e.data) && /\s$/.test(lastData)
    const fresh =
      own ||
      lastKind !== kind ||
      now - lastTime > PAUSE_MS ||
      caret !== lastCaret ||
      el.selectionStart !== el.selectionEnd ||
      wordStart
    if (fresh) push(snap(el))
    lastKind = own ? null : kind
    lastTime = now
    lastData = e.data ?? ""
  }

  function onInput(event: Event) {
    const el = event.currentTarget as Field
    typed = el.value
    lastCaret = el.selectionStart ?? -1
  }

  function onKeydown(raw: Event) {
    const event = raw as KeyboardEvent
    if (!on()) return
    // Cmd+Y is not redo on a Mac (it is History in Safari), so Y is Ctrl's only.
    const which = matchesCombo(event, "Ctrl+Z")
      ? "undo"
      : matchesCombo(event, "Ctrl+Shift+Z") || (matchesCombo(event, "Ctrl+Y") && !event.metaKey)
        ? "redo"
        : null
    if (!which) return
    event.preventDefault()
    step(event.currentTarget as Field, which)
  }

  function step(el: Field, which: "undo" | "redo") {
    const from = which === "undo" ? undo : redo
    const to = which === "undo" ? redo : undo
    const state = from[from.length - 1]
    if (!state) return
    if (options.accept && !options.accept(state.value, el.value)) return
    from.pop()
    to.push(snap(el))
    restoring = true
    el.value = state.value
    // Email and number inputs have no selection to set.
    try {
      el.setSelectionRange(state.start, state.end)
    } catch {}
    typed = state.value
    el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: which === "undo" ? "historyUndo" : "historyRedo" }))
    restoring = false
    // The next keystroke starts a step of its own rather than joining whatever came before the undo.
    lastKind = null
    lastCaret = el.selectionStart ?? -1
  }

  // A value written from outside: what the field showed before it is a step to come back to.
  watch(
    () => options.value() ?? "",
    (next) => {
      const el = toValue(target)
      // Typed: the field already holds it (the browser runs this between the input event's listeners, so it cannot wait for a flag).
      if (!el || restoring || !on() || next === typed || el.value === next) {
        typed = next
        return
      }
      push(snap(el))
      typed = next
      lastKind = null
    },
    { flush: "pre" },
  )

  let bound: Field | null = null
  function bind(el: Field | null | undefined) {
    if (bound === el) return
    if (bound) {
      bound.removeEventListener("beforeinput", onBeforeInput)
      bound.removeEventListener("input", onInput)
      bound.removeEventListener("keydown", onKeydown)
    }
    bound = el ?? null
    if (!bound) return
    bound.addEventListener("beforeinput", onBeforeInput)
    bound.addEventListener("input", onInput)
    bound.addEventListener("keydown", onKeydown)
    typed = bound.value
  }
  watch(() => toValue(target), bind, { immediate: true, flush: "post" })
  onScopeDispose(() => bind(null))

  return {
    /** Forget every step (a field reused for another record). */
    clear: () => {
      undo = []
      redo = []
      lastKind = null
    },
    canUndo: () => undo.length > 0,
    canRedo: () => redo.length > 0,
  }
}

export type TextHistory = ReturnType<typeof useTextHistory>
