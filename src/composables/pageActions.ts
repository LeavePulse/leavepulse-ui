/*
 * Acting on an element an assistant found in a page snapshot, the way a
 * person would: the events a real click, typing, a choice or a right-click
 * produce, so the kit's controls (reka triggers that open on pointerdown,
 * v-model fields, context menus) respond as they do to a person.
 *
 *   const node = pickElement(pageSnapshot(), { role: "button", name: "Save" })
 *   await actOn(node, "click")
 *   await actOn(pickElement(tree, { role: "combobox", name: "Language" }), "select", "Deutsch")
 */
import { elementOf } from "./pageSnapshot"
import type { UiNode } from "./uiTree"

export type UiAction = "click" | "fill" | "select" | "check" | "focus" | "open_menu"

const nextFrame = (view: Window) => new Promise<void>((resolve) => view.requestAnimationFrame(() => resolve()))
const squash = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase()

function resolve(target: Element | UiNode | string): HTMLElement {
  const el = typeof target === "object" && "tagName" in target ? target : elementOf(target)
  if (!el) throw new Error("the element is gone from the page; take a new snapshot")
  return el as HTMLElement
}

function centre(el: Element) {
  el.scrollIntoView({ block: "nearest", inline: "nearest" })
  const r = el.getBoundingClientRect()
  return { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }
}

function press(el: HTMLElement) {
  const view = el.ownerDocument.defaultView ?? window
  const at = { bubbles: true, cancelable: true, composed: true, button: 0, ...centre(el) }
  el.dispatchEvent(new view.PointerEvent("pointerdown", { ...at, pointerType: "mouse", isPrimary: true, buttons: 1 }))
  el.dispatchEvent(new view.MouseEvent("mousedown", { ...at, buttons: 1 }))
  if (el.ownerDocument.activeElement !== el && el.tabIndex >= -1) el.focus({ preventScroll: true })
  el.dispatchEvent(new view.PointerEvent("pointerup", { ...at, pointerType: "mouse", isPrimary: true }))
  el.dispatchEvent(new view.MouseEvent("mouseup", at))
  el.dispatchEvent(new view.MouseEvent("click", at))
}

/* Sets a field's value through the native setter, so a framework that tracks the property (Vue's v-model) hears the input event. */
function fillField(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const view = el.ownerDocument.defaultView ?? window
  const proto = el instanceof view.HTMLTextAreaElement ? view.HTMLTextAreaElement.prototype : view.HTMLInputElement.prototype
  el.focus({ preventScroll: true })
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value)
  el.dispatchEvent(new view.InputEvent("input", { bubbles: true, inputType: "insertReplacementText", data: value }))
  el.dispatchEvent(new view.Event("change", { bubbles: true }))
}

function editable(el: HTMLElement): HTMLInputElement | HTMLTextAreaElement | HTMLElement | null {
  if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable) return el
  return el.querySelector<HTMLElement>("input:not([type=hidden]), textarea, [contenteditable=true]")
}

/* The option to choose among those now on screen: exact label first, then the only one containing it. */
function findOption(doc: Document, value: string): HTMLElement | null {
  const want = squash(value)
  const options = [...doc.querySelectorAll<HTMLElement>("[role=option], [role=menuitemradio], [role=menuitem]")].filter((o) => o.getClientRects().length)
  const label = (o: HTMLElement) => squash(o.getAttribute("aria-label") ?? o.textContent ?? "")
  const exact = options.find((o) => label(o) === want)
  if (exact) return exact
  const containing = options.filter((o) => label(o).includes(want))
  return containing.length === 1 ? containing[0]! : null
}

/**
 * Does `action` to the element (an Element, a snapshot node or its id):
 * `click`; `fill` a field with `value`; `select` the option named `value` (a
 * native select, or a combobox that opens a list); `check` a checkbox,
 * radio or switch (`value` "false" unchecks); `focus`; `open_menu` (its
 * right-click menu). Rejects with a reason a model can act on.
 */
export async function actOn(target: Element | UiNode | string, action: UiAction, value?: string): Promise<void> {
  const el = resolve(target)
  const doc = el.ownerDocument
  const view = doc.defaultView ?? window
  if (el.matches(":disabled") || el.getAttribute("aria-disabled") === "true") throw new Error("the element is disabled")
  switch (action) {
    case "focus":
      el.focus()
      return
    case "click":
      press(el)
      return
    case "fill": {
      const field = editable(el)
      if (!field) throw new Error("the element takes no text; fill a textbox")
      if (field instanceof view.HTMLInputElement || field instanceof view.HTMLTextAreaElement) fillField(field, value ?? "")
      else {
        field.focus()
        doc.getSelection()?.selectAllChildren(field)
        doc.execCommand("insertText", false, value ?? "")
      }
      return
    }
    case "check": {
      const want = value === undefined ? true : !/^(false|0|off|no)$/i.test(value)
      const input = el instanceof view.HTMLInputElement ? el : el.querySelector<HTMLInputElement>("input[type=checkbox], input[type=radio]")
      const now = input ? input.checked : el.getAttribute("aria-checked") === "true" || el.getAttribute("aria-pressed") === "true" || el.getAttribute("data-state") === "checked"
      if (now !== want) press(input && !input.getClientRects().length ? el : (input ?? el))
      return
    }
    case "select": {
      if (value === undefined) throw new Error("select needs the option's name as the value")
      if (el instanceof view.HTMLSelectElement) {
        const want = squash(value)
        const option = [...el.options].find((o) => squash(o.label || o.text) === want || o.value === value)
        if (!option) throw new Error(`no option ${JSON.stringify(value)}; options: ${[...el.options].map((o) => JSON.stringify(o.label || o.text)).join(", ")}`)
        el.value = option.value
        el.dispatchEvent(new view.Event("input", { bubbles: true }))
        el.dispatchEvent(new view.Event("change", { bubbles: true }))
        return
      }
      let option = findOption(doc, value)
      if (!option) {
        press(el)
        for (let i = 0; i < 20 && !option; i++) {
          await nextFrame(view)
          option = findOption(doc, value)
        }
      }
      if (!option) throw new Error(`no option ${JSON.stringify(value)} appeared; open the list and take a snapshot to see the options`)
      press(option)
      return
    }
    case "open_menu": {
      const at = centre(el)
      el.dispatchEvent(new view.MouseEvent("contextmenu", { bubbles: true, cancelable: true, composed: true, button: 2, buttons: 2, ...at }))
      return
    }
    default:
      throw new Error(`unknown action ${JSON.stringify(action)}; one of click, fill, select, check, focus, open_menu`)
  }
}
