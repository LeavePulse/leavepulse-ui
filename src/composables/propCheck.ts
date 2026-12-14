import { Teleport, type ComponentPublicInstance, type Plugin, type VNode } from "vue"

/*
 * Development check for a misspelt prop on a kit component.
 *
 * A prop a component does not declare falls through as an attribute with no
 * error, and vue-tsc's own `checkUnknownProps` cannot tell that apart from the
 * `id`, `title` or `aria-*` an app rightly passes through. Here the attribute
 * is checked against the element it would land on, so `<LpTooltip text>` is
 * reported and `<LpInput autocomplete>` is not.
 *
 * Install it in development only:
 *
 *   if (import.meta.env.DEV) app.use(lpPropCheck)
 *
 * The Nuxt module does that on its own. Attributes of a third-party library
 * that nothing here can know go in `ignore`.
 *
 * It also reports a button with nothing to call it by: an LpButton showing
 * only its `icon`, with no `aria-label`, `aria-labelledby` or `title`. A
 * screen reader says just "button" there, and a voice user has no word to say.
 */
export interface PropCheckOptions {
  /** Attributes that are not a mistake: exact names or patterns. */
  ignore?: (string | RegExp)[]
  /** Where a report goes. Defaults to console.warn. */
  warn?: (message: string) => void
  /** Report an icon-only LpButton without a name. On by default. */
  names?: boolean
}

const KIT_COMPONENT = /^Lp[A-Z]/
const ALWAYS_ALLOWED = /^(data-|aria-|on[A-Z])/
const GLOBAL_ATTRIBUTES = new Set([
  "accesskey", "class", "contenteditable", "dir", "draggable", "enterkeyhint", "for", "hidden",
  "id", "inert", "inputmode", "is", "key", "lang", "nonce", "popover", "ref", "role", "slot",
  "spellcheck", "style", "tabindex", "title", "translate",
])
/* Where a component with `inheritAttrs: false` hands its attributes on to. */
const FORWARD_TARGETS = "input, textarea, select, button, a, img, form, label"

const propertiesByTag = new Map<string, Set<string>>()

function propertiesOf(el: Element): Set<string> {
  let known = propertiesByTag.get(el.tagName)
  if (!known) {
    known = new Set<string>()
    for (const name in el) known.add(name.toLowerCase())
    propertiesByTag.set(el.tagName, known)
  }
  return known
}

const normalized = (name: string) => name.replaceAll("-", "").toLowerCase()

/** The attributes no element under this component could take. */
export function unknownAttributes(
  attributes: string[],
  elements: Element[],
  ignore: PropCheckOptions["ignore"] = [],
): string[] {
  return attributes.filter((name) => {
    if (ALWAYS_ALLOWED.test(name) || GLOBAL_ATTRIBUTES.has(name.toLowerCase())) return false
    if (ignore.some((rule) => (typeof rule === "string" ? rule === name : rule.test(name)))) return false
    const key = normalized(name)
    return !elements.some((el) => propertiesOf(el).has(key))
  })
}

/*
 * The elements a component rendered at its top. Not `$el`: with several roots
 * (a trigger and its portal) that is the fragment's empty text anchor, which
 * made every attribute look unknown. A teleport's content is left out, since
 * nothing a caller passes lands there.
 */
function rootElements(vnode: VNode | null | undefined, out: Element[] = []): Element[] {
  if (!vnode || vnode.type === Teleport) return out
  if (vnode.component) return rootElements(vnode.component.subTree, out)
  const el = vnode.el as Node | null
  if (el?.nodeType === 1) {
    out.push(el as Element)
    return out
  }
  if (Array.isArray(vnode.children)) for (const child of vnode.children) if (child && typeof child === "object") rootElements(child as VNode, out)
  return out
}

/** The part of the DOM a name check reads: an element's attributes and children. */
export interface NamedNode {
  nodeType: number
  textContent: string | null
  childNodes: ArrayLike<NamedNode>
  getAttribute?: (name: string) => string | null
}

const filled = (value: string | null | undefined) => !!value && value.trim() !== ""

/* The words a screen reader would read out of an element: hidden parts and live regions (a busy spinner's "Loading…") left out. */
function spokenText(node: NamedNode): string {
  if (node.nodeType === 3) return node.textContent ?? ""
  if (node.nodeType !== 1) return ""
  if (node.getAttribute?.("aria-hidden") === "true" || node.getAttribute?.("role") === "status") return ""
  if (filled(node.getAttribute?.("aria-label"))) return node.getAttribute?.("aria-label") ?? ""
  return Array.from(node.childNodes, spokenText).join("")
}

/** Whether a control has a name: a label attribute, a title, or words inside it. */
export function hasAccessibleName(el: NamedNode): boolean {
  return ["aria-label", "aria-labelledby", "title"].some((name) => filled(el.getAttribute?.(name))) || filled(spokenText(el))
}

function renderedElements(instance: ComponentPublicInstance): Element[] {
  return rootElements(instance.$.subTree).flatMap((el) => [el, ...el.querySelectorAll(FORWARD_TARGETS)])
}

export const lpPropCheck: Plugin<[PropCheckOptions?]> = {
  install(app, options = {}) {
    const warn = options.warn ?? ((message: string) => console.warn(message))
    const reported = new Set<string>()
    app.mixin({
      mounted(this: ComponentPublicInstance) {
        const name = this.$options.__name
        if (!name || !KIT_COMPONENT.test(name)) return
        if (name === "LpButton" && options.names !== false) {
          const el = rootElements(this.$.subTree)[0]
          const icon = (this.$props as { icon?: string }).icon
          if (el && !hasAccessibleName(el)) {
            const id = `${name}:name:${icon ?? ""}`
            if (!reported.has(id)) {
              reported.add(id)
              warn(`[@leavepulse/ui] <LpButton${icon ? ` icon="${icon}"` : ""}> has no name: give it an aria-label or a title, or a label in its slot.`)
            }
          }
        }
        const attributes = Object.keys(this.$attrs)
        if (!attributes.length) return
        for (const attribute of unknownAttributes(attributes, renderedElements(this), options.ignore)) {
          const id = `${name}:${attribute}`
          if (reported.has(id)) continue
          reported.add(id)
          warn(`[@leavepulse/ui] <${name}> has no prop "${attribute}". Props: ${Object.keys(this.$props).join(", ")}`)
        }
      },
    })
  },
}
