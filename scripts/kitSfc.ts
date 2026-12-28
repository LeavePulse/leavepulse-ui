import vue from "@vitejs/plugin-vue"
import type { Plugin } from "vite"
import postcss from "postcss"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { basename } from "node:path"

/*
 * How a component of the kit is compiled, wherever that happens: the library,
 * the preview, the browser tests. Three things no component has to remember
 * (docs/flex.md):
 *
 * 1. A class put together in a template goes through `partClass`, so what the
 *    app said about a part beats the class of its state.
 * 2. Props take the app's defaults (`kitComponent`).
 * 3. The marked element carries `data-size`, `data-variant` and `data-tone`,
 *    and a `data-part` its owner gives it stands over `root`.
 * 4. The styles of a component are in `@layer components`, under the utilities
 *    an app writes in `ui`.
 */
const SRC = fileURLToPath(new URL("../src/", import.meta.url))
const isKit = (id: string) => id.startsWith(SRC) && /\.vue(?:\?|$)/.test(id) && !/type=style/.test(id)
const isKitStyle = (id: string) => id.startsWith(SRC) && /\.vue\?.*type=style/.test(id)
const MERGE = JSON.stringify(`${SRC}composables/useMergedClass.ts`)
const KIT = JSON.stringify(`${SRC}composables/kitComponent.ts`)

/** Whether a component has classes of the app's in hand: through `ui`, or its merged `class`. */
const TAKES_APP_CLASSES = /useMergedClass|classMarks|useUi\b|\.ui\b/

const STATE = ["size", "variant", "tone"]
const kebab = (name: string) => name.replace(/\B([A-Z])/g, "-$1").toLowerCase()

/** The config key of a component: LpObjectRow is `objectRow`. */
export const configKey = (file: string): string | undefined => {
  const name = /^Lp([A-Z]\w*)\.vue$/.exec(basename(file))?.[1]
  return name && name[0].toLowerCase() + name.slice(1)
}

interface TemplateNode {
  type: number
  tag?: string
  tagType?: number
  loc: unknown
  children?: TemplateNode[]
  props?: { type: number; name: string; value?: { content: string }; arg?: { content?: string } }[]
}

const named = (node: TemplateNode, name: string) =>
  node.props?.some((prop) => (prop.type === 6 ? prop.name === name : prop.name === "bind" && prop.arg?.content === name))

/** The element that stands for the component: its own `data-lp-*` marker, or the part `root`. */
export const isMarked = (node: TemplateNode, file: string): boolean =>
  !!named(node, `data-lp-${kebab(basename(file, ".vue").slice(2))}`) ||
  !!node.props?.some((prop) => prop.type === 6 && prop.name === "data-part" && prop.value?.content === "root")

const elements = (within: TemplateNode): TemplateNode[] =>
  (within.children ?? []).flatMap((child) => (child.type === 1 ? [child, ...elements(child)] : []))

/* The later of two attributes wins, and a component's `root` is the weaker name. An inner part that takes the attributes (the row of a strip) keeps its own. */
function ownerNamesPart(el: TemplateNode) {
  const at = el.props?.findIndex((prop) => prop.type === 6 && prop.name === "data-part" && prop.value?.content === "root") ?? -1
  if (at > 0 && el.props!.some((prop) => prop.type === 7 && prop.name === "bind" && !prop.arg)) el.props!.unshift(...el.props!.splice(at, 1))
}

/* Runs on the whole template, before the elements: a component with no marker of its own is its single root. */
function stateAttributes(node: unknown, context: unknown) {
  const { filename, bindingMetadata } = context as { filename: string; bindingMetadata: Record<string, string> }
  const root = node as TemplateNode
  if (root.type !== 0 || !filename.startsWith(SRC)) return
  for (const el of elements(root)) ownerNamesPart(el)
  if (!configKey(filename)) return
  const props = STATE.filter((prop) => bindingMetadata[prop]?.startsWith("props"))
  if (!props.length) return
  let targets = elements(root).filter((el) => isMarked(el, filename))
  const tops = root.children!.filter((child) => child.type === 1)
  if (!targets.length && tops.length === 1 && (tops[0].tagType === 0 || tops[0].tag === "component")) targets = tops
  for (const el of targets) {
    const text = (content: string, isStatic: boolean) => ({ type: 4, loc: el.loc, content, isStatic, constType: isStatic ? 3 : 0 })
    for (const prop of props)
      if (!named(el, `data-${prop}`))
        el.props!.unshift({ type: 7, name: "bind", loc: el.loc, arg: text(`data-${prop}`, true), exp: text(`$props.${prop}`, false), modifiers: [] } as never)
  }
}

const ORDER = "properties, theme, base, components, utilities"
/* What Vue puts on an element while it comes, goes or moves is a moment of it, over whatever it wears at rest. */
const MOMENT = /-(?:enter|leave|appear)(?:-|\b)|-move\b/
const NAMES = /^(?:layer|property|font-face|.*keyframes)$/

/**
 * A stylesheet with its rules in `components`, so the utilities an app writes
 * in `ui` win over them. Outside stay the classes of a transition, and a rule
 * after a comment that begins "over utilities". The order of the layers is
 * named first: a chunk's styles may come before the app's.
 */
export function layered(css: string): string {
  const sheet = postcss.parse(css)
  const out = postcss.root()
  let layer: postcss.AtRule | undefined
  let over = false
  sheet.each((node) => {
    if (node.type === "comment") return void (over = /^\W*over utilities\b/.test(node.text))
    const stays = over || (node.type === "atrule" && NAMES.test(node.name))
    over = false
    const rest = stays ? node.clone() : only(node, true)
    if (rest) out.append(rest)
    const under = stays ? undefined : only(node, false)
    if (rest) layer = undefined
    if (!under) return
    if (!layer) out.append((layer = postcss.atRule({ name: "layer", params: "components", nodes: [] })))
    layer.append(under)
  })
  if (layer || out.some((node) => node.type === "atrule" && node.name === "layer")) out.prepend(postcss.atRule({ name: "layer", params: ORDER }))
  return out.toString()
}

/** The node with only its rules for a moment, or only the others; nothing when none is left. */
function only(node: postcss.ChildNode, moment: boolean): postcss.ChildNode | undefined {
  if (node.type === "rule") return MOMENT.test(node.selector) === moment ? node.clone() : undefined
  if (node.type !== "atrule" || !node.nodes) return moment ? undefined : node.clone()
  const kept = node.nodes.flatMap((child) => only(child, moment) ?? [])
  return kept.length ? node.clone({ nodes: kept }) : undefined
}

/** Vue's plugin and the kit's, for a Vite config. */
export function kitSfc(): Plugin[] {
  return [
    vue({ template: { compilerOptions: { nodeTransforms: [stateAttributes as never] } } }),
    {
      name: "lp-kit-sfc",
      transform(code, id) {
        if (isKitStyle(id)) return { code: layered(code), map: null }
        if (!isKit(id)) return
        let out = code
        const taken: string[] = []
        // One with no part to override (LpIcon) stays clear of the class merge, and of its weight.
        const file = id.split("?")[0]!
        const takes = !configKey(file) || TAKES_APP_CLASSES.test(code)
        for (const [theirs, ours] of !takes ? [] : [["normalizeClass", "partClass"], ["mergeProps", "partProps"]])
          out = out.replace(new RegExp(`\\b${theirs} as (_${theirs}),? ?`), (_, local) => {
            taken.push(`${ours} as ${local}`)
            return ""
          })
        if (taken.length) out = `import { ${taken.join(", ")} } from ${MERGE};${out}`
        if (!id.includes("?")) {
          const key = configKey(id)
          // The script may be a module of its own, and this one say nothing of it.
          const joins = takes || TAKES_APP_CLASSES.test(readFileSync(file, "utf8"))
          out = out.replace(/^export default (.*)$(?![\s\S]*^export default )/m, (_, value: string) => `export default /*#__PURE__*/ _kitComponent(${value.replace(/;$/, "")}, ${key ? `"${key}"` : "undefined"}${joins ? ", _joinRoot" : ""})`)
          if (joins) out = `import { joinRoot as _joinRoot } from ${MERGE};${out}`
          out = `import { kitComponent as _kitComponent } from ${KIT};${out}`
        }
        return out === code ? undefined : { code: out, map: null }
      },
    },
  ]
}
