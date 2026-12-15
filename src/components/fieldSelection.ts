/*
 * Selections inside a text field (<textarea>, <input>): the browser keeps them
 * as offsets in the value, not as a DOM Range, so there is no box to place
 * anything against. A mirror is laid over the field with its font, padding,
 * wrapping and scroll, the text up to the selection written into it, and the
 * selected words measured there.
 */

export type TextField = HTMLTextAreaElement | HTMLInputElement

/* Input types whose value is text with a caret: the others (email, number) have no selectionStart. */
const TEXT_TYPES = new Set(["text", "search", "url", "tel", ""])

/** Whether `el` is a field whose selection can be read and replaced: a textarea, or a text-like input (not a password). */
export function isTextField(el: unknown): el is TextField {
  if (!el || typeof el !== "object" || !("tagName" in el)) return false
  const tag = (el as Element).tagName
  if (tag === "TEXTAREA") return true
  return tag === "INPUT" && TEXT_TYPES.has(((el as HTMLInputElement).getAttribute("type") ?? "").toLowerCase())
}

/** A field's selection: offsets in its value, and the words. Null when collapsed or blank. */
export interface FieldSelection {
  field: TextField
  from: number
  to: number
  text: string
}

export function fieldSelectionOf(field: TextField): FieldSelection | null {
  const from = field.selectionStart
  const to = field.selectionEnd
  if (from === null || to === null || from === to) return null
  const text = field.value.slice(from, to)
  if (!text.trim()) return null
  return { field, from, to, text }
}

const COPIED = [
  "boxSizing", "width", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderStyle",
  "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
  "fontFamily", "fontSize", "fontWeight", "fontStyle", "fontVariant", "fontStretch", "fontFeatureSettings", "lineHeight",
  "letterSpacing", "wordSpacing", "textTransform", "textIndent", "tabSize", "direction", "textAlign",
] as const

/**
 * The box of `from`..`to` in `field`, in viewport coordinates, clipped to
 * the field's visible area (a selection scrolled out of view sits at the
 * nearest edge). For a selection over several lines it is the box of all of
 * them; the first line's box when that is taller than the field.
 */
export function fieldSelectionRect(field: TextField, from: number, to: number): DOMRect {
  const doc = field.ownerDocument
  const view = doc.defaultView ?? window
  const style = view.getComputedStyle(field)
  const box = field.getBoundingClientRect()
  const mirror = doc.createElement("div")
  const s = mirror.style
  for (const key of COPIED) s[key] = style[key]
  const area = field.tagName === "TEXTAREA"
  Object.assign(s, {
    position: "fixed",
    left: `${box.left}px`,
    top: `${box.top}px`,
    height: `${box.height}px`,
    visibility: "hidden",
    pointerEvents: "none",
    overflow: "hidden",
    whiteSpace: area ? "pre-wrap" : "pre",
    overflowWrap: area ? "break-word" : "normal",
    borderColor: "transparent",
  })
  const value = field.value
  mirror.append(doc.createTextNode(value.slice(0, from)))
  const mark = doc.createElement("span")
  mark.textContent = value.slice(from, to) || "​"
  mirror.append(mark, doc.createTextNode(value.slice(to) + (area ? "\n" : "")))
  doc.body.append(mirror)
  mirror.scrollTop = field.scrollTop
  mirror.scrollLeft = field.scrollLeft
  const rects = [...mark.getClientRects()]
  mirror.remove()
  const inner = {
    left: box.left + parseFloat(style.borderLeftWidth),
    right: box.right - parseFloat(style.borderRightWidth),
    top: box.top + parseFloat(style.borderTopWidth),
    bottom: box.bottom - parseFloat(style.borderBottomWidth),
  }
  const clampX = (x: number) => Math.min(inner.right, Math.max(inner.left, x))
  const clampY = (y: number) => Math.min(inner.bottom, Math.max(inner.top, y))
  if (!rects.length) return new DOMRect(inner.left, inner.top, 0, 0)
  const visible = rects.filter((r) => r.bottom > inner.top && r.top < inner.bottom)
  const use = visible.length ? visible : [rects[0]!]
  const left = clampX(Math.min(...use.map((r) => r.left)))
  const right = clampX(Math.max(...use.map((r) => r.right)))
  const top = clampY(Math.min(...use.map((r) => r.top)))
  const bottom = clampY(Math.max(...use.map((r) => r.bottom)))
  return new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top))
}

/**
 * Puts `next` in place of `from`..`to`, selected, as typing would: on the
 * field's undo stack where the browser allows (`insertText`), else with
 * `setRangeText` and an `input` event, so a v-model hears it either way.
 */
export function replaceInField(field: TextField, from: number, to: number, next: string): void {
  const doc = field.ownerDocument
  field.focus({ preventScroll: true })
  field.setSelectionRange(from, to)
  let done = false
  try {
    done = doc.execCommand("insertText", false, next)
  } catch {
    done = false
  }
  if (!done || field.value.slice(from, from + next.length) !== next) {
    field.setRangeText(next, from, to, "end")
    const view = doc.defaultView ?? window
    field.dispatchEvent(new view.InputEvent("input", { bubbles: true, inputType: "insertReplacementText", data: next }))
  }
  field.setSelectionRange(from, from + next.length)
}
