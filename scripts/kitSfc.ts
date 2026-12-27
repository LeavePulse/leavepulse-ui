import vue from "@vitejs/plugin-vue"
import type { Plugin } from "vite"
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
 * 3. The marked element carries `data-size`, `data-variant` and `data-tone`.
 */
const SRC = fileURLToPath(new URL("../src/", import.meta.url))
const isKit = (id: string) => id.startsWith(SRC) && /\.vue(?:\?|$)/.test(id) && !/type=style/.test(id)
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

/* Runs on the whole template, before the elements: a component with no marker of its own is its single root. */
function stateAttributes(node: unknown, context: unknown) {
  const { filename, bindingMetadata } = context as { filename: string; bindingMetadata: Record<string, string> }
  const root = node as TemplateNode
  if (root.type !== 0 || !filename.startsWith(SRC) || !configKey(filename)) return
  const props = STATE.filter((prop) => bindingMetadata[prop]?.startsWith("props"))
  if (!props.length) return
  const elements = (within: TemplateNode): TemplateNode[] =>
    (within.children ?? []).flatMap((child) => (child.type === 1 ? [child, ...elements(child)] : []))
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

/** Vue's plugin and the kit's, for a Vite config. */
export function kitSfc(): Plugin[] {
  return [
    vue({ template: { compilerOptions: { nodeTransforms: [stateAttributes as never] } } }),
    {
      name: "lp-kit-sfc",
      transform(code, id) {
        if (!isKit(id)) return
        let out = code
        const taken: string[] = []
        // One with no part to override (LpIcon) stays clear of the class merge, and of its weight.
        for (const [theirs, ours] of !TAKES_APP_CLASSES.test(code) ? [] : [["normalizeClass", "partClass"], ["mergeProps", "partProps"]])
          out = out.replace(new RegExp(`\\b${theirs} as (_${theirs}),? ?`), (_, local) => {
            taken.push(`${ours} as ${local}`)
            return ""
          })
        if (taken.length) out = `import { ${taken.join(", ")} } from ${MERGE};${out}`
        if (!id.includes("?")) {
          const key = configKey(id)
          out = out.replace(/^export default (.*)$(?![\s\S]*^export default )/m, (_, value: string) => `export default /*#__PURE__*/ _kitComponent(${value.replace(/;$/, "")}${key ? `, "${key}"` : ""})`)
          out = `import { kitComponent as _kitComponent } from ${KIT};${out}`
        }
        return out === code ? undefined : { code: out, map: null }
      },
    },
  ]
}
