import { isRef, unref, watch, type ComponentPublicInstance, type Ref } from "vue"
import { isElement, isHTMLElement } from "./realm"
import { focusableIn } from "./spatialNav"
import { useView, viewDocument } from "./useView"

/*
 * One focus policy for every window the kit draws (LpModal, LpDrawer, the
 * confirm dialog, and anything built on them), so a person learns it once:
 *
 * - Where the keyboard lands on open. A confirmation lands on its primary
 *   action, so Enter confirms; a new, empty form on its first field; a window
 *   that edits or shows something on the window itself (no ring), so Enter
 *   does nothing by surprise and Tab starts at the first control. The close
 *   button is never the landing spot: it is first in the DOM and last in use.
 * - Enter in a one-line field presses the primary action, Ctrl/Cmd+Enter
 *   presses it from anywhere (a textarea keeps Enter for new lines). The press
 *   is the button's own click, so a disabled, `confirm="hold"` or busy button
 *   refuses it exactly as it refuses a pointer.
 * - On close, focus goes back to whatever opened the window.
 *
 * The ring is the browser's `:focus-visible`: drawn when the window was opened
 * from the keyboard, not after a click.
 */

/**
 * Where focus lands when a window opens.
 *
 * - `"auto"` (default): an element marked `data-lp-autofocus` (or `autofocus`)
 *   wins; otherwise a form whose text fields are all empty (creating
 *   something) lands on its first field, a form with something filled in
 *   (editing) on the window itself; a window without fields lands on its
 *   primary action when it has one it declares (`data-lp-primary`, a submit
 *   button, or the confirm button of an `alertdialog`), else on the window.
 * - `"primary"`: the primary action; when it is disabled (waiting on a
 *   condition, such as typed text) the first field, where the condition is met.
 * - `"first-field"`: the first field.
 * - `"none"`: the window itself, without a ring; Tab moves to the first control.
 * - a CSS selector, an element, a template ref or a getter: that element.
 */
export type DialogInitialFocus =
  | "auto"
  | "primary"
  | "first-field"
  | "none"
  | (string & {})
  | HTMLElement
  | Ref<HTMLElement | ComponentPublicInstance | null | undefined>
  | (() => HTMLElement | null | undefined)

const TEXT_FIELD = [
  "input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=reset]):not([type=file]):not([type=range]):not([type=color]):not([type=image])",
  "textarea",
  "[contenteditable]:not([contenteditable='false'])",
  "[role='textbox']",
].join(",")

const FIELD = [TEXT_FIELD, "select", "[role='combobox']", "button[aria-haspopup='listbox']", "button[data-part='trigger'][id]", "input[type=checkbox]", "input[type=radio]", "[role='checkbox']", "[role='switch']", "[role='radio']", "[role='slider']", "[role='spinbutton']"].join(",")

/* A one-line text entry: where Enter has nothing of its own to do. */
const SINGLE_LINE = "input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=reset]):not([type=file]):not([type=range]):not([type=color]):not([type=image])"

/* Filled buttons, the look a footer gives the one action it is for. */
const FILLED = ":is(button, a, [role='button']):is([data-variant='solid'], [data-variant='action'], [data-variant='danger'])"

/** Marks the window's primary action for the focus policy. Any element; LpConfirmDialog marks its confirm button. */
export const PRIMARY_ATTR = "data-lp-primary"
/** On a field (or around it): Enter there does not press the primary action. */
export const NO_ENTER_SUBMIT_ATTR = "data-lp-no-enter-submit"

function visible(el: Element): boolean {
  if (el.closest("[aria-hidden='true'], [data-hidden], [inert]")) return false
  const html = el as HTMLElement
  if (typeof html.checkVisibility === "function") return html.checkVisibility({ visibilityProperty: true })
  return el.getClientRects().length > 0
}

function disabled(el: Element): boolean {
  return el.matches(":disabled") || el.getAttribute("aria-disabled") === "true"
}

/* Can take focus now: rendered, enabled, not a hidden form proxy reka draws for its switches. */
function focusable(el: Element): el is HTMLElement {
  if (!isHTMLElement(el) || disabled(el) || !visible(el)) return false
  if (el.getAttribute("tabindex") === "-1" && !el.isContentEditable) return false
  if (el.matches("input, textarea") && (el as HTMLInputElement).readOnly) return false
  return true
}

function isClose(el: Element): boolean {
  return el.closest("[data-lp-dialog-close], [data-part='close']") !== null
}

/**
 * The window's primary action. Declared: `data-lp-primary`, then a submit
 * button. With `guess`, also the one filled button (solid, action or danger
 * LpButton) in the window's own footer, when there is exactly one.
 */
export function findPrimary(panel: HTMLElement, guess: boolean): HTMLElement | null {
  const declared = panel.querySelector<HTMLElement>(`[${PRIMARY_ATTR}]`)
  if (declared && visible(declared)) return declared
  const submit = [...panel.querySelectorAll<HTMLElement>("button[type=submit], input[type=submit]")].find((el) => visible(el) && !isClose(el))
  if (submit) return submit
  if (!guess) return null
  const footer = panel.querySelector<HTMLElement>(":scope > [data-part='footer']")
  if (!footer) return null
  const filled = [...footer.querySelectorAll<HTMLElement>(FILLED)].filter(visible)
  return filled.length === 1 ? filled[0]! : null
}

function fieldsIn(panel: HTMLElement): HTMLElement[] {
  return [...panel.querySelectorAll(FIELD)].filter((el): el is HTMLElement => focusable(el) && !isClose(el))
}

function isEmpty(el: HTMLElement): boolean {
  if (el.matches("input, textarea")) return (el as HTMLInputElement).value === ""
  return (el.textContent ?? "").trim() === ""
}

function resolveTarget(target: Exclude<DialogInitialFocus, "auto" | "primary" | "first-field" | "none">, panel: HTMLElement): HTMLElement | null {
  if (typeof target === "string") return panel.querySelector<HTMLElement>(target)
  if (typeof target === "function") return target() ?? null
  if (isRef(target)) {
    const value = unref(target)
    if (!value) return null
    return isElement(value) ? (value as HTMLElement) : ((value as ComponentPublicInstance).$el as HTMLElement | null)
  }
  return target
}

/**
 * Where focus should land in `panel`, or null for the window itself. `alert`
 * lets an `alertdialog` (a confirmation) count its one filled footer button as
 * the primary action without marking it.
 */
export function pickInitialFocus(panel: HTMLElement, mode: DialogInitialFocus, alert = false): HTMLElement | null {
  const firstField = () => fieldsIn(panel)[0] ?? null
  const primary = (guess: boolean) => {
    const found = findPrimary(panel, guess)
    return found && focusable(found) ? found : null
  }
  if (mode === "none") return null
  if (mode === "first-field") return firstField()
  if (mode === "primary") return primary(true) ?? firstField()
  if (mode !== "auto") {
    const el = resolveTarget(mode, panel)
    return el && focusable(el) ? el : null
  }
  const marked = [...panel.querySelectorAll("[data-lp-autofocus], [autofocus]")].find(focusable)
  if (marked) return marked
  const fields = fieldsIn(panel)
  const text = fields.filter((el) => el.matches(TEXT_FIELD))
  if (fields.length) {
    // A confirmation whose action waits on a field (typed text before a
    // delete) lands where the condition is met.
    const waiting = alert ? findPrimary(panel, true) : null
    if (waiting && disabled(waiting)) return fields[0]!
    if (text.length && text.every(isEmpty)) return fields[0]!
    return null
  }
  return primary(alert)
}

export interface DialogFocusOptions {
  /** The window's panel: the box with its header, body and footer. */
  panel: () => HTMLElement | null | undefined
  /** The element that takes focus as "the window itself" (tabindex=-1, no ring). Defaults to the panel. */
  container?: () => HTMLElement | null | undefined
  open: () => boolean
  initialFocus: () => DialogInitialFocus | undefined
  /** Enter in a one-line field presses the primary action. Default true. */
  enterSubmits?: () => boolean | undefined
  /** The window is an `alertdialog`: its one filled footer button counts as the primary action. */
  alert?: () => boolean
}

/**
 * The window focus policy as handlers: bind `onOpenAutoFocus` and
 * `onCloseAutoFocus` to reka's DialogContent (or vaul's DrawerContent) and
 * `onKeydown` to it, and the window behaves like every other one in the kit.
 */
export function useDialogFocus(options: DialogFocusOptions) {
  let opener: HTMLElement | null = null
  // The document the window opens in (an LpFrame's, inside one).
  const view = useView()

  // Sync: the element that opened the window still has focus here; by the
  // time a render runs, reka may already have moved it inside.
  watch(
    options.open,
    (open) => {
      if (!open || typeof window === "undefined") return
      const doc = viewDocument(view.value)
      const active = doc.activeElement
      const panel = options.panel()
      opener = isHTMLElement(active) && active !== doc.body && !panel?.contains(active) ? active : null
    },
    { immediate: true, flush: "sync" },
  )

  function container(): HTMLElement | null {
    return options.container?.() ?? options.panel() ?? null
  }

  function focusContainer(): boolean {
    const box = container()
    if (!box) return false
    if (!box.hasAttribute("tabindex")) box.setAttribute("tabindex", "-1")
    box.focus({ preventScroll: true })
    return box.ownerDocument.activeElement === box
  }

  function onOpenAutoFocus(event: Event) {
    const panel = options.panel()
    if (!panel) return
    const mode = options.initialFocus() ?? "auto"
    const target = pickInitialFocus(panel, mode, options.alert?.() ?? false)
    if (target) {
      target.focus({ preventScroll: true })
      if (target.ownerDocument.activeElement === target) {
        event.preventDefault()
        return
      }
    }
    if (focusContainer()) event.preventDefault()
  }

  function onCloseAutoFocus(event: Event) {
    event.preventDefault()
    const back = opener
    opener = null
    // Not `focusable`: the page is still aria-hidden behind the closing window here.
    if (!back || !back.isConnected || disabled(back)) return
    back.focus({ preventScroll: true })
  }

  /* Tab from the window itself starts at the first control of the body, past the close button. */
  function tabFromContainer(event: KeyboardEvent): boolean {
    const box = container()
    const panel = options.panel()
    if (!box || !panel || event.target !== box) return false
    const tabbable = focusableIn(box).filter((el) => el.tabIndex >= 0 || el.isContentEditable)
    if (!tabbable.length) return false
    const body = panel.querySelector("[data-part='body']")
    const next = event.shiftKey
      ? tabbable[tabbable.length - 1]
      : (tabbable.find((el) => body?.contains(el)) ?? tabbable.find((el) => !isClose(el)) ?? tabbable[0])
    if (!next) return false
    event.preventDefault()
    next.focus()
    return true
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Tab") {
      tabFromContainer(event)
      return
    }
    if (event.key !== "Enter" || event.defaultPrevented || event.isComposing || event.keyCode === 229) return
    if (event.repeat || event.altKey || event.shiftKey) return
    if ((options.enterSubmits?.() ?? true) === false) return
    const panel = options.panel()
    const target = event.target
    if (!panel || !isHTMLElement(target) || !container()?.contains(target)) return
    if (target.closest(`[${NO_ENTER_SUBMIT_ATTR}]`)) return
    const chord = event.ctrlKey || event.metaKey
    if (!chord) {
      if (!target.matches(SINGLE_LINE)) return
      // An open list (a combobox, an autocomplete) owns Enter: it picks.
      if (target.getAttribute("aria-expanded") === "true") return
    }
    const primary = findPrimary(panel, true)
    if (!primary || primary.contains(target)) return
    event.preventDefault()
    if (disabled(primary)) return
    primary.click()
  }

  return { onOpenAutoFocus, onCloseAutoFocus, onKeydown }
}
