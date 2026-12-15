/*
 * A page as a tree of elements (roles, names, states), the way a screen
 * reader sees it, in a form an assistant can read and act on by meaning
 * rather than by where things are drawn: "the button named Save", not a
 * click at a point.
 *
 * This half is pure: the tree's shape, its compact text form (one line per
 * element, the shape of Playwright's ARIA snapshot) and finding one element
 * by role and name or by the id a snapshot printed. `pageSnapshot` builds the
 * tree from the DOM, `actOn` acts on what was found.
 */

/** One element of the page. */
export interface UiNode {
  /** Stable while the element exists, so an assistant can act on what it saw in an earlier snapshot. */
  id: string
  /** Lowercase ARIA role: `button`, `textbox`, `checkbox`, `tab`, `heading`, `text`, … */
  role: string
  /** The accessible name ("" when it has none). */
  name: string
  /** What it holds: a field's text, a select's choice, a slider's value. */
  value?: string
  /** Any of `disabled`, `focused`, `selected`, `checked`, `mixed`, `pressed`, `expanded`, `collapsed`, `offscreen`, `truncated`. */
  states: string[]
  /** Left, top, width, height as fractions of the viewport (0 to 1). */
  bounds?: [number, number, number, number]
  children: UiNode[]
}

/** How much of the page a snapshot walks. */
export interface UiLimits {
  depth: number
  nodes: number
}

export const DEFAULT_UI_LIMITS: UiLimits = { depth: 40, nodes: 1500 }

/** Which element to pick: the id a snapshot printed, or a role and a name (the `nth` of several with that exact name, from 0). */
export type UiPick = { id: string } | { role: string; name: string; nth?: number }

const WRAPPERS = new Set(["group", "generic", "none", "presentation"])

/** A nameless group (or generic) with one child carries nothing to read or act on: it is folded into that child. */
export function isWrapper(node: UiNode): boolean {
  return WRAPPERS.has(node.role) && !node.name && !node.value && !node.states.length && node.children.length === 1
}

/** Flattens control characters and cuts long text with an ellipsis. */
export function clipText(text: string, max: number): string {
  const flat = text.replace(/[\u0000-\u001f\u007f]+/g, " ")
  const chars = [...flat]
  return chars.length > max ? chars.slice(0, max).join("") + "…" : flat
}

export interface RenderSnapshotOptions {
  /** Print each element's centre (`@0.82,0.12`, fractions of the viewport). Default true. */
  bounds?: boolean
}

/**
 * The tree as indented lines, one element each:
 * `- button "Play" [focused] @0.82,0.12 #e42`.
 */
export function renderSnapshot(root: UiNode, options: RenderSnapshotOptions = {}): string {
  const withBounds = options.bounds ?? true
  const lines: string[] = []
  const line = (node: UiNode, depth: number) => {
    if (isWrapper(node)) return line(node.children[0]!, depth)
    let out = `${"  ".repeat(depth)}- ${node.role}`
    if (node.name) out += ` ${JSON.stringify(clipText(node.name, 120))}`
    if (node.value) out += ` = ${JSON.stringify(clipText(node.value, 120))}`
    if (node.states.length) out += ` [${node.states.join(", ")}]`
    if (withBounds && node.bounds) {
      const [x, y, w, h] = node.bounds
      out += ` @${(x + w / 2).toFixed(2)},${(y + h / 2).toFixed(2)}`
    }
    if (node.id) out += ` #${node.id}`
    lines.push(out)
    for (const child of node.children) line(child, depth + 1)
  }
  line(root, 0)
  return lines.join("\n") + "\n"
}

function walk(node: UiNode, out: UiNode[]): UiNode[] {
  out.push(node)
  for (const child of node.children) walk(child, out)
  return out
}

/**
 * The element `pick` names in `root`, or an Error that says why there is
 * none, with the names it could have meant so the next try can be right. A
 * name matches exactly, ignoring case; failing that, the only element of the
 * role whose name contains it does.
 */
export function pickElement(root: UiNode, pick: UiPick): UiNode {
  const all = walk(root, [])
  if ("id" in pick) {
    const found = all.find((n) => n.id === pick.id)
    if (!found) throw new Error(`no element #${pick.id} on the page now; take a new snapshot, ids go when their elements do`)
    return found
  }
  const role = pick.role.trim().toLowerCase()
  const name = pick.name.trim().toLowerCase()
  const nth = pick.nth ?? 0
  const ofRole = all.filter((n) => n.role === role)
  const exact = ofRole.filter((n) => n.name.trim().toLowerCase() === name)
  if (exact[nth]) return exact[nth]
  const containing = ofRole.filter((n) => n.name.toLowerCase().includes(name))
  if (!exact.length && nth === 0 && containing.length === 1) return containing[0]!
  throw new Error(noMatch(role, pick.name, nth, exact, containing, ofRole))
}

/**
 * What a heading titles: a synthetic `region` named after the heading, with the
 * heading and the siblings after it up to the next one holding a heading. When
 * the heading stands last in its container (a header with only the title), the
 * container's own following siblings are taken instead, all of them. Throws like pickElement
 * when no heading matches.
 */
export function headingSection(root: UiNode, name: string, nth = 0): UiNode {
  const heading = pickElement(root, { role: "heading", name, nth })
  const parents = new Map<UiNode, UiNode>()
  const index = (node: UiNode) => {
    for (const child of node.children) {
      parents.set(child, node)
      index(child)
    }
  }
  index(root)
  let anchor: UiNode = heading
  for (;;) {
    const parent = parents.get(anchor)
    if (!parent) return heading
    const at = parent.children.indexOf(anchor)
    const after = parent.children.slice(at + 1)
    if (!after.length) {
      anchor = parent
      continue
    }
    const stop = anchor === heading ? after.findIndex((node) => walk(node, []).some((inner) => inner.role === "heading")) : -1
    const body = stop === -1 ? after : after.slice(0, stop)
    if (!body.length) return heading
    return { id: heading.id, role: "region", name: heading.name, states: [], children: [heading, ...body] }
  }
}

function names(nodes: UiNode[]): string {
  const seen = [...new Set(nodes.map((n) => JSON.stringify(clipText(n.name, 60))))]
  const shown = seen.slice(0, 15).join(", ")
  return seen.length > 15 ? `${shown} and ${seen.length - 15} more` : shown
}

function noMatch(role: string, name: string, nth: number, exact: UiNode[], containing: UiNode[], ofRole: UiNode[]): string {
  const quoted = JSON.stringify(name)
  if (exact.length) return `only ${exact.length} ${role} named ${quoted}; nth ${nth} counts from 0`
  if (containing.length > 1) return `${containing.length} ${role}s have ${quoted} in their name: ${names(containing)}; name one exactly`
  if (!ofRole.length) return `no ${role} on the page; take a snapshot to see its roles`
  return `no ${role} named ${quoted}; ${role}s: ${names(ofRole)}`
}
