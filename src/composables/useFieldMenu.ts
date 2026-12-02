import { computed, onScopeDispose, ref, toValue, watch, type ComputedRef, type MaybeRefOrGetter } from "vue"
import type { ContextMenuItemDef } from "../components/LpContextMenu.vue"
import { joinMenus, useMenuItems, type MenuLabels, type UseMenuItems } from "../components/menuItems"
import type { TextHistory } from "./useTextHistory"

/*
 * One right-click menu for every text field: Undo / Redo, Cut, Copy, Paste,
 * Select all, Clear, Reset to default, then the component's own items and the
 * app's `menuItems`.
 *
 * Every edit goes through the real <input> or <textarea>, as typing does: a
 * `beforeinput` the field may refuse (LpInput's `restrict`, a mask), then the
 * text, then an `input` event. So v-model, masks, counters and the field's own
 * undo history (useTextHistory) see a menu's Paste exactly as they see Ctrl+V.
 * Where the field has no history of its own, the browser's editing command is
 * used, so its native Ctrl+Z still covers the edit.
 *
 * Cut and Copy take the selection, or the whole value when nothing is
 * selected. Paste reads the clipboard inside the click; where the browser
 * refuses (no permission, plain http), a toast names the keys that paste.
 * Shift+right-click still shows the browser's own menu (spell-check).
 *
 *   const el = ref<HTMLInputElement | null>(null)
 *   const history = useTextHistory(el, { value: () => props.modelValue })
 *   const { items } = useFieldMenu(el, { history, extra: () => props.menuItems })
 *   <LpContextMenu :items="items" :touch="false">…</LpContextMenu>
 */

type Field = HTMLInputElement | HTMLTextAreaElement

export type FieldMenuKey = "undo" | "redo" | "cut" | "copy" | "paste" | "selectAll" | "clear" | "reset"

/** What the field is like at the right-click, for `fieldMenuPlan`. */
export interface FieldMenuState {
  /** Typing changes it: not read-only, not disabled. */
  editable: boolean
  /** Its text may be copied (false for a masked password). */
  copyable: boolean
  /** It keeps its own undo history (useTextHistory). */
  history: boolean
  canUndo: boolean
  canRedo: boolean
  empty: boolean
  /** A value Reset puts back is known. */
  hasDefault: boolean
  /** The value already is that default. */
  atDefault: boolean
  /** Whether Clear is offered: some fields clear through a button or not at all. Default true. */
  clearable?: boolean
}

export interface FieldMenuStep {
  key: FieldMenuKey
  disabled: boolean
  separatorBefore?: boolean
}

/** Which items a field's menu holds, in order, in groups. */
export function fieldMenuPlan(s: FieldMenuState): FieldMenuStep[] {
  const groups: FieldMenuStep[][] = [
    s.history && s.editable
      ? [
          { key: "undo", disabled: !s.canUndo },
          { key: "redo", disabled: !s.canRedo },
        ]
      : [],
    [
      ...(s.copyable && s.editable ? [{ key: "cut" as const, disabled: s.empty }] : []),
      ...(s.copyable ? [{ key: "copy" as const, disabled: s.empty }] : []),
      ...(s.editable ? [{ key: "paste" as const, disabled: false }] : []),
    ],
    [{ key: "selectAll", disabled: s.empty }],
    [
      ...(s.editable && s.clearable !== false ? [{ key: "clear" as const, disabled: s.empty }] : []),
      ...(s.editable && s.hasDefault ? [{ key: "reset" as const, disabled: s.atDefault }] : []),
    ],
  ]
  const out: FieldMenuStep[] = []
  for (const group of groups) {
    group.forEach((step, i) => out.push(i === 0 && out.length ? { ...step, separatorBefore: true } : step))
  }
  return out
}

/** What Cut and Copy take: the selection, or the whole value when nothing is selected. */
export function selectedOrAll(value: string, start: number, end: number): { text: string; start: number; end: number } {
  const a = Math.max(0, Math.min(start, end, value.length))
  const b = Math.min(value.length, Math.max(start, end))
  return a === b ? { text: value, start: 0, end: value.length } : { text: value.slice(a, b), start: a, end: b }
}

/**
 * Replaces `start..end` of the field with `text` as an edit the field hears:
 * the browser's editing command where the field is focused and keeps no
 * history of its own (so native undo covers it), else a refusable
 * `beforeinput`, the text, and an `input` event.
 */
export function editField(el: Field, start: number, end: number, text: string, inputType: string, native = true): void {
  try {
    el.setSelectionRange(start, end)
  } catch {
    // Email and number inputs have no selection; the edit then covers the whole value.
    start = 0
    end = el.value.length
  }
  const doc = el.ownerDocument
  if (native && doc.activeElement === el) {
    try {
      if (text ? doc.execCommand("insertText", false, text) : start !== end && doc.execCommand("delete", false)) return
    } catch {
      // No editing commands here: the events below do the same.
    }
  }
  const view = doc.defaultView ?? globalThis
  const before = new view.InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType, data: text || null })
  if (!el.dispatchEvent(before)) return
  el.setRangeText(text, start, end, "end")
  el.dispatchEvent(new view.InputEvent("input", { bubbles: true, inputType, data: text || null }))
}

/*
 * A menu takes focus while it is open, and gives it back to the field as it
 * closes (LpContextMenu does). An edit waits for that, so the browser's own
 * editing command acts on the field; a field the menu does not give focus
 * back to (it was never focused) is edited a moment later all the same.
 */
const BACK_MS = 700
function whenBack(el: Field, run: () => void): void {
  const doc = el.ownerDocument
  let done = false
  const go = () => {
    if (done) return
    done = true
    el.removeEventListener("focus", onFocus)
    clearTimeout(timer)
    if (el.isConnected) run()
  }
  // After the focus handlers: LpContextMenu puts the old selection back right after focusing.
  const onFocus = () => setTimeout(go, 0)
  const timer = setTimeout(go, BACK_MS)
  if (doc.activeElement === el) onFocus()
  else el.addEventListener("focus", onFocus)
}

export interface FieldMenuOptions {
  /** False: no menu, the browser's own. */
  enabled?: () => boolean | undefined
  /** The field's undo history: adds Undo and Redo. */
  history?: TextHistory | null
  /** Typing changes the field. Default: not disabled and not read-only, read from the element. */
  editable?: () => boolean
  /** Its text may be copied. Default: anything but a masked password. */
  copyable?: () => boolean
  /** Offer Clear. Default true. */
  clearable?: () => boolean
  /** The value Reset to default puts back; none, no Reset. */
  defaultValue?: () => string | null | undefined
  /** Clear by other means than emptying the text (a model of its own). */
  clear?: () => void
  /**
   * Takes a menu Paste before it reaches the field, given the text and what
   * was selected at the right-click; true when handled (a tag field splitting
   * a pasted list into tags), false to paste as typing.
   */
  paste?: (text: string, at: { start: number; end: number }) => boolean
  /** Reset by other means than writing `defaultValue` into the text (still offered only with a `defaultValue`). */
  reset?: () => void
  /** The component's own items, after the editing ones; built with the shared builders and labels it is handed. */
  own?: (menu: UseMenuItems) => readonly ContextMenuItemDef[] | null | undefined
  /** The app's extras (a `menuItems` prop), last. */
  extra?: () => readonly ContextMenuItemDef[] | null | undefined
  /** A `labels` prop over scope "menu". */
  labels?: () => Partial<MenuLabels> | undefined
}

export interface UseFieldMenu {
  /** The menu's items, for LpContextMenu's `items`. Empty when it is off. */
  items: ComputedRef<ContextMenuItemDef[]>
  /** The shared item builders with the kit's labels, for a component's own items. */
  menu: UseMenuItems
  /** Writes text over what was selected at the right-click, once the menu has given focus back. */
  insert: (text: string, inputType?: string) => void
}

export function useFieldMenu(target: MaybeRefOrGetter<Field | null | undefined>, options: FieldMenuOptions = {}): UseFieldMenu {
  const menu = useMenuItems(options.labels)
  // Bumped at every right-click, so the items (what is selected, whether undo has a step) are read afresh.
  const tick = ref(0)
  let at = { start: 0, end: 0 }

  function remember(event: Event) {
    const el = event.currentTarget as Field
    at = { start: el.selectionStart ?? 0, end: el.selectionEnd ?? 0 }
    tick.value++
  }

  let bound: Field | null = null
  function bind(el: Field | null | undefined) {
    if (bound === el) return
    bound?.removeEventListener("contextmenu", remember)
    bound = el ?? null
    if (!bound) return
    bound.addEventListener("contextmenu", remember)
    // Mounted by the right-click itself (FieldMenu, loaded on demand): the selection now is the one it hit.
    at = { start: bound.selectionStart ?? 0, end: bound.selectionEnd ?? 0 }
  }
  watch(() => toValue(target), bind, { immediate: true, flush: "post" })
  onScopeDispose(() => bind(null))

  const el = () => toValue(target) ?? null
  const native = () => !options.history

  function edit(start: number, end: number, text: string, inputType: string) {
    const field = el()
    if (field) whenBack(field, () => editField(field, start, end, text, inputType, native()))
  }

  function historyStep(inputType: string) {
    const field = el()
    const view = field?.ownerDocument.defaultView
    if (field && view) field.dispatchEvent(new view.InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType }))
  }

  function insert(text: string, inputType = "insertFromPaste") {
    edit(at.start, at.end, text, inputType)
  }

  const actions: Record<FieldMenuKey, () => void> = {
    // As the browser's own Undo and Redo arrive, which the field's history answers (useTextHistory).
    undo: () => historyStep("historyUndo"),
    redo: () => historyStep("historyRedo"),
    cut: () => {
      const field = el()
      if (!field) return
      const part = selectedOrAll(field.value, at.start, at.end)
      menu.copyText(part.text)
      edit(part.start, part.end, "", "deleteByCut")
    },
    copy: () => {
      const field = el()
      if (field) menu.copyText(selectedOrAll(field.value, at.start, at.end).text)
    },
    paste: () => menu.pasteText((text) => {
      if (!options.paste?.(text, at)) insert(text)
    }),
    selectAll: () => {
      const field = el()
      if (field) whenBack(field, () => field.select())
    },
    clear: () => {
      if (options.clear) return options.clear()
      const field = el()
      if (field) edit(0, field.value.length, "", "deleteContentBackward")
    },
    reset: () => {
      if (options.reset) return options.reset()
      const field = el()
      const value = options.defaultValue?.()
      if (field && value != null) edit(0, field.value.length, value, "insertReplacementText")
    },
  }

  const items = computed<ContextMenuItemDef[]>(() => {
    void tick.value
    if (options.enabled?.() === false) return []
    const field = el()
    const l = menu.labels.value
    const value = field?.value ?? ""
    const def = options.defaultValue?.()
    const editable = options.editable ? options.editable() : !!field && !field.disabled && !field.readOnly
    const plan = fieldMenuPlan({
      editable,
      copyable: options.copyable ? options.copyable() : field?.type !== "password",
      history: !!options.history,
      canUndo: !!options.history?.canUndo(),
      canRedo: !!options.history?.canRedo(),
      empty: value === "",
      hasDefault: def != null,
      atDefault: def != null && value === def,
      clearable: options.clearable?.(),
    })
    const look: Record<FieldMenuKey, Pick<ContextMenuItemDef, "label" | "icon" | "shortcut">> = {
      undo: { label: l.undo, icon: "lucide:rotate-ccw", shortcut: "Ctrl+Z" },
      redo: { label: l.redo, icon: "lucide:rotate-cw", shortcut: "Ctrl+Shift+Z" },
      cut: { label: l.cut, icon: "lucide:scissors", shortcut: "Ctrl+X" },
      copy: { label: l.copy, icon: "lucide:copy", shortcut: "Ctrl+C" },
      paste: { label: l.paste, icon: "lucide:clipboard", shortcut: "Ctrl+V" },
      selectAll: { label: l.selectAll, icon: "lucide:check-check", shortcut: "Ctrl+A" },
      clear: { label: l.clear, icon: "lucide:eraser" },
      reset: { label: l.reset, icon: "lucide:history" },
    }
    const own = plan.map((step) => ({ ...look[step.key], disabled: step.disabled, separatorBefore: step.separatorBefore, onSelect: actions[step.key] }))
    return joinMenus(own, options.own?.(menu), options.extra?.())
  })

  return { items, menu, insert }
}
