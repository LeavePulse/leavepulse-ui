/*
 * The DOM half of the page tree (uiTree.ts): `pageSnapshot` walks the page
 * the way assistive technology reads it, and `elementOf` hands back the
 * element behind an id it printed.
 *
 * - Roles: the `role` attribute, else the tag's implicit role (a link with an
 *   href, button, the input types, select, headings, lists, landmarks…).
 *   Plain divs and spans have none: their children are lifted into the parent.
 * - Names: aria-labelledby, aria-label, a field's <label> (for= or around
 *   it), placeholder, alt, then the text inside for roles named by their
 *   content (button, link, tab, option, menu item, heading, cell…), then title.
 * - Text between elements becomes `text` nodes, so a paragraph reads as words.
 * - Skipped: hidden elements (hidden, aria-hidden, inert, not rendered),
 *   anything inside `[data-lp-private]` or `exclude`, and a password field's
 *   value (the field is listed, its value never is).
 * - Ids live as long as the element (a WeakMap and a counter), so an id from
 *   an earlier snapshot still finds the same element while it exists.
 */
import { DEFAULT_UI_LIMITS, type UiLimits, type UiNode } from "./uiTree"

export interface PageSnapshotOptions {
  /** How deep and how many elements to walk. */
  limits?: Partial<UiLimits>
  /**
   * A selector whose matches (and everything inside them) are left out: secrets on screen, the assistant's own panel.
   * When the only open modals are left out this way, the page they hide (`aria-hidden` with `data-aria-hidden`) is read.
   */
  exclude?: string
  /** Measure each element's box (fractions of the viewport). Default true. */
  bounds?: boolean
}

const ids = new WeakMap<Element, string>()
const byId = new Map<string, WeakRef<Element>>()
let counter = 0

/** The stable id of an element (made on first sight). */
export function elementId(el: Element): string {
  let id = ids.get(el)
  if (!id) {
    id = `e${++counter}`
    ids.set(el, id)
    byId.set(id, new WeakRef(el))
  }
  return id
}

/** The element behind an id (or a node) from a snapshot, while it is still on the page. */
export function elementOf(target: string | UiNode): Element | null {
  const id = typeof target === "string" ? target : target.id
  const el = byId.get(id)?.deref() ?? null
  if (!el || !el.isConnected) {
    byId.delete(id)
    return null
  }
  return el
}

const INPUT_ROLES: Record<string, string> = {
  checkbox: "checkbox", radio: "radio", range: "slider", number: "spinbutton", button: "button", submit: "button",
  reset: "button", image: "button", search: "searchbox", email: "textbox", tel: "textbox", url: "textbox", text: "textbox",
  password: "textbox", "": "textbox",
}
const TAG_ROLES: Record<string, string> = {
  BUTTON: "button", SUMMARY: "button", TEXTAREA: "textbox", OPTION: "option", UL: "list", OL: "list", MENU: "list",
  LI: "listitem", NAV: "navigation", MAIN: "main", ASIDE: "complementary", FORM: "form", TABLE: "table", TR: "row",
  TD: "cell", TH: "columnheader", DIALOG: "dialog", FIELDSET: "group", DETAILS: "group", PROGRESS: "progressbar",
  METER: "meter", HR: "separator", ARTICLE: "article", P: "paragraph", BLOCKQUOTE: "blockquote", CODE: "code",
  H1: "heading", H2: "heading", H3: "heading", H4: "heading", H5: "heading", H6: "heading", DL: "list", LABEL: "generic",
  OUTPUT: "status", IFRAME: "iframe", STRONG: "strong", EM: "emphasis", PRE: "code", FIGURE: "figure",
}
/* Roles whose name is the text inside them. */
const NAMED_BY_CONTENT = new Set([
  "button", "link", "tab", "option", "menuitem", "menuitemcheckbox", "menuitemradio", "heading", "cell", "columnheader",
  "rowheader", "treeitem", "switch", "checkbox", "radio", "tooltip", "listitem", "row", "strong", "emphasis", "code",
])
/* Roles whose subtree is not walked: their text is their name, and nothing inside is its own control. */
const LEAVES = new Set(["textbox", "searchbox", "combobox", "slider", "spinbutton", "img", "separator", "progressbar", "meter"])

function roleOf(el: Element): string {
  const explicit = el.getAttribute("role")?.trim().split(/\s+/)[0]
  if (explicit) return explicit.toLowerCase()
  const tag = el.tagName
  if (tag === "A" || tag === "AREA") return el.hasAttribute("href") ? "link" : "generic"
  if (tag === "INPUT") return INPUT_ROLES[(el.getAttribute("type") ?? "").toLowerCase()] ?? "textbox"
  if (tag === "SELECT") return (el as HTMLSelectElement).multiple || (el as HTMLSelectElement).size > 1 ? "listbox" : "combobox"
  if (tag === "IMG") return el.getAttribute("alt") === "" ? "presentation" : "img"
  if (tag === "SVG" || tag === "svg") return el.getAttribute("aria-label") ? "img" : "presentation"
  if (tag === "SECTION") return el.hasAttribute("aria-label") || el.hasAttribute("aria-labelledby") ? "region" : "generic"
  if (tag === "HEADER") return el.closest("main, article, section, aside, nav") ? "generic" : "banner"
  if (tag === "FOOTER") return el.closest("main, article, section, aside, nav") ? "generic" : "contentinfo"
  return TAG_ROLES[tag] ?? "generic"
}

const squash = (text: string) => text.replace(/\s+/g, " ").trim()

/* The text inside an element as it is read: hidden parts skipped, images by their alt. */
function textOf(el: Element, skip: (el: Element) => boolean): string {
  let out = ""
  for (const child of el.childNodes) {
    if (child.nodeType === 3) out += child.textContent ?? ""
    else if (child.nodeType === 1) {
      const c = child as Element
      if (skip(c)) continue
      if (c.tagName === "IMG") out += ` ${c.getAttribute("alt") ?? ""} `
      else out += ` ${c.getAttribute("aria-label") ?? textOf(c, skip)} `
    }
  }
  return squash(out)
}

function labelOf(el: Element, skip: (el: Element) => boolean): string {
  const doc = el.ownerDocument
  const by = el.getAttribute("aria-labelledby")
  if (by) {
    const text = by.split(/\s+/).map((id) => doc.getElementById(id)).filter((x): x is HTMLElement => !!x).map((x) => textOf(x, () => false)).join(" ")
    if (squash(text)) return squash(text)
  }
  const aria = el.getAttribute("aria-label")
  if (aria && squash(aria)) return squash(aria)
  const tag = el.tagName
  const labelled = (el as HTMLInputElement).labels
  if (labelled?.length) {
    const text = squash([...labelled].map((l) => textOf(l, (c) => c === el || skip(c))).join(" "))
    if (text) return text
  }
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    const field = el as HTMLInputElement
    if (field.type === "button" || field.type === "submit" || field.type === "reset") return squash(field.value)
    const placeholder = el.getAttribute("placeholder")
    if (placeholder) return squash(placeholder)
  }
  if (tag === "IMG") return squash(el.getAttribute("alt") ?? "")
  return ""
}

const isTag = <T extends Element>(el: Element, tag: string): el is T => el.tagName === tag

function valueOf(el: Element, role: string): string | undefined {
  const text = el.getAttribute("aria-valuetext") ?? el.getAttribute("aria-valuenow")
  if (text) return text
  if (isTag<HTMLInputElement>(el, "INPUT")) {
    if (el.type === "password") return undefined
    if (el.type === "checkbox" || el.type === "radio" || el.type === "button" || el.type === "submit") return undefined
    return el.value || undefined
  }
  if (isTag<HTMLTextAreaElement>(el, "TEXTAREA")) return el.value || undefined
  if (isTag<HTMLSelectElement>(el, "SELECT")) return [...el.selectedOptions].map((o) => squash(o.label || o.text)).join(", ") || undefined
  if (role === "combobox" || role === "textbox" || role === "searchbox") {
    const inner = squash((el as HTMLElement).innerText ?? el.textContent ?? "")
    return inner || undefined
  }
  return undefined
}

function statesOf(el: Element, role: string, focused: Element | null, offscreen: boolean): string[] {
  const states: string[] = []
  const html = el as HTMLElement & { disabled?: boolean; checked?: boolean; indeterminate?: boolean; selected?: boolean }
  if (html.disabled === true || el.getAttribute("aria-disabled") === "true" || el.closest("fieldset:disabled")) states.push("disabled")
  if (focused === el) states.push("focused")
  if (el.getAttribute("aria-selected") === "true" || (isTag<HTMLOptionElement>(el, "OPTION") && el.selected)) states.push("selected")
  const checked = el.getAttribute("aria-checked")
  if (checked === "mixed" || html.indeterminate === true) states.push("mixed")
  else if (checked === "true" || (isTag<HTMLInputElement>(el, "INPUT") && (el.type === "checkbox" || el.type === "radio") && el.checked)) states.push("checked")
  if (el.getAttribute("aria-pressed") === "true") states.push("pressed")
  const expanded = el.getAttribute("aria-expanded")
  if (expanded === "true" || (isTag<HTMLDetailsElement>(el, "DETAILS") && el.open)) states.push("expanded")
  else if (expanded === "false" || (isTag<HTMLDetailsElement>(el, "DETAILS") && !el.open)) states.push("collapsed")
  if (offscreen) states.push("offscreen")
  void role
  return states
}

const MODAL = '[role="dialog"], [role="alertdialog"], dialog[open]'

/*
 * A modal hides the page behind it with `aria-hidden`, marked `data-aria-hidden`
 * (the aria-hidden package that reka and most modal libraries use). When every
 * open modal is one the snapshot leaves out (the assistant's own drawer), that
 * hiding is the assistant's doing, not the page's, and the page is read as seen.
 */
function behindExcludedModal(doc: Document, exclude: string | undefined): boolean {
  if (!exclude) return false
  const modals = [...doc.querySelectorAll(MODAL)]
  return modals.length > 0 && modals.every((m) => !!m.closest(exclude))
}

function hidden(el: Element, view: Window, lifted: boolean): boolean {
  const ariaHidden = el.getAttribute("aria-hidden") === "true" && !(lifted && el.getAttribute("data-aria-hidden") === "true")
  if (el.hasAttribute("hidden") || ariaHidden || el.hasAttribute("inert")) return true
  if (el.tagName === "SCRIPT" || el.tagName === "STYLE" || el.tagName === "TEMPLATE" || el.tagName === "NOSCRIPT") return true
  const style = view.getComputedStyle(el)
  return style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse"
}

/**
 * The page (or `root`) as a tree an assistant can read: render it with
 * `renderSnapshot`, find an element with `pickElement`, act with `actOn`.
 */
export function pageSnapshot(root?: Element | null, options: PageSnapshotOptions = {}): UiNode {
  const start = root ?? document.body
  const doc = start.ownerDocument
  const view = doc.defaultView ?? window
  const limits = { ...DEFAULT_UI_LIMITS, ...options.limits }
  const measure = options.bounds ?? true
  const focused = doc.activeElement
  const vw = view.innerWidth || 1
  const vh = view.innerHeight || 1
  let budget = limits.nodes
  let truncated = false

  const excluded = (el: Element) =>
    el.hasAttribute("data-lp-private") || (!!options.exclude && el.matches(options.exclude))
  const lifted = behindExcludedModal(doc, options.exclude)
  const skip = (el: Element) => excluded(el) || hidden(el, view, lifted)

  function box(el: Element): { bounds?: UiNode["bounds"]; offscreen: boolean } {
    if (!measure) return { offscreen: false }
    const r = el.getBoundingClientRect()
    if (!r.width && !r.height) return { offscreen: false }
    const offscreen = r.bottom <= 0 || r.right <= 0 || r.top >= vh || r.left >= vw
    return { bounds: [r.left / vw, r.top / vh, r.width / vw, r.height / vh], offscreen }
  }

  /* Children of `el` as nodes: text runs, elements with a role, and the lifted children of those without. */
  function childrenOf(el: Element, depth: number, withText: boolean): UiNode[] {
    const out: UiNode[] = []
    let text = ""
    const flushText = () => {
      const t = squash(text)
      text = ""
      if (t && withText && budget > 0) {
        budget--
        out.push({ id: "", role: "text", name: t, states: [], children: [] })
      }
    }
    const kids = el.shadowRoot ? [...el.shadowRoot.childNodes] : [...el.childNodes]
    for (const child of kids) {
      if (budget <= 0) {
        truncated = true
        break
      }
      if (child.nodeType === 3) {
        text += child.textContent ?? ""
        continue
      }
      if (child.nodeType !== 1) continue
      const c = child as Element
      if (skip(c)) continue
      // A label that names a control on the page is that control's name; its words are not repeated as text.
      if (isTag<HTMLLabelElement>(c, "LABEL") && c.control && !skip(c.control)) {
        const inner = c.control && c.contains(c.control) ? nodeOf(c.control, depth) : null
        if (inner) {
          flushText()
          out.push(inner)
        }
        continue
      }
      const node = nodeOf(c, depth)
      if (!node) continue
      if (node.role === "generic" && !node.name && !node.states.length) {
        // A plain box: its words join the run of text around it, its children take its place.
        const inline = node.children.every((n) => n.role === "text")
        if (inline) text += ` ${node.children.map((n) => n.name).join(" ")} `
        else {
          flushText()
          out.push(...node.children)
        }
        continue
      }
      flushText()
      out.push(node)
    }
    flushText()
    return out
  }

  function nodeOf(el: Element, depth: number): UiNode | null {
    if (depth > limits.depth) {
      truncated = true
      return null
    }
    let role = roleOf(el)
    if (role === "presentation" || role === "none") role = "generic"
    const plain = role === "generic"
    if (!plain) budget--
    let name = labelOf(el, skip)
    if (!name && NAMED_BY_CONTENT.has(role)) name = textOf(el, skip)
    if (!name) name = squash(el.getAttribute("title") ?? "")
    const { bounds, offscreen } = plain ? { bounds: undefined, offscreen: false } : box(el)
    const node: UiNode = {
      id: plain ? "" : elementId(el),
      role,
      name: plain ? "" : name,
      value: plain ? undefined : valueOf(el, role),
      states: plain ? [] : statesOf(el, role, focused, offscreen),
      bounds,
      children: [],
    }
    if (!LEAVES.has(role)) node.children = childrenOf(el, depth + 1, !NAMED_BY_CONTENT.has(role) || !name)
    if (node.value === undefined) delete node.value
    if (node.bounds === undefined) delete node.bounds
    return node
  }

  const top: UiNode = {
    id: elementId(start),
    role: start === doc.body ? "document" : roleOf(start),
    name: start === doc.body ? squash(doc.title) : labelOf(start, skip),
    states: [],
    children: [],
  }
  top.children = childrenOf(start, 1, true)
  if (truncated) top.states.push("truncated")
  return top
}
