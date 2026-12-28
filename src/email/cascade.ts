import { compile } from "css-select"
import type { Element } from "domhandler"
import postcss, { type AtRule, type ChildNode, type Container, type Rule } from "postcss"
import selectors, { type Container as SelectorNode } from "postcss-selector-parser"

type Weight = [number, number, number]
type Condition = readonly [kind: "media" | "container", query: string]
export interface SheetRule {
  text: string
  root: boolean
  weight: Weight
  layer: string | null
  conditions: Condition[]
  declarations: [prop: string, value: string, important: boolean][]
  order: number
  needs: string | null
  test?: (el: Element) => boolean
}
export interface StyleSheet {
  rules: SheetRule[]
  registered: Record<string, { inherits: boolean; initial?: string }>
  matches: WeakMap<Element, SheetRule[]>
  /** Rules by a class their subject must carry, so an element is tested only against rules that can hold. */
  byClass: Map<string, SheetRule[]>
  open: SheetRule[]
}
export interface Environment {
  scheme: "light" | "dark"
  viewport: number
  container: number
}

const NEVER = /:(hover|focus|focus-visible|focus-within|active|disabled|checked|visited|target|autofill|open|popover-open|indeterminate|placeholder-shown|read-only|fullscreen|modal|host)\b|::|:-/

function weigh(node: SelectorNode<string | undefined>): Weight {
  const total: Weight = [0, 0, 0]
  const add = (w: Weight) => w.forEach((n, i) => (total[i as 0]! += n))
  node.each((n) => {
    if (n.type === "id") add([1, 0, 0])
    else if (n.type === "class" || n.type === "attribute") add([0, 1, 0])
    else if (n.type === "tag") add([0, 0, 1])
    else if (n.type === "pseudo" && n.value !== ":where") {
      if (/^:(is|not|has)$/.test(n.value)) add((n.nodes.map(weigh).sort(byWeight).pop() ?? [0, 0, 0]) as Weight)
      else if (/^::?(before|after)$/.test(n.value)) add([0, 0, 1])
      else add([0, 1, 0])
    }
  })
  return total
}
function subjectClass(selector: SelectorNode<string | undefined>): string | null {
  let name: string | null = null
  selector.each((n) => {
    if (n.type === "combinator") name = null
    else if (n.type === "class") name = n.value
  })
  return name
}
const byWeight = (a: Weight, b: Weight) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

export function parseSheet(css: string): StyleSheet {
  const layers: string[] = []
  const rules: SheetRule[] = []
  const registered: StyleSheet["registered"] = {}
  const known = (name: string) => {
    if (!layers.includes(name)) layers.push(name)
    return name
  }
  const addRule = (rule: Rule, layer: string | null, conditions: Condition[]) => {
    const declarations = rule.nodes.flatMap((d): SheetRule["declarations"] => (d.type === "decl" ? [[d.prop, d.value, !!d.important]] : []))
    if (!declarations.length) return
    selectors((list) =>
      list.each((one) => {
        const text = String(one).trim()
        const root = /^(:root|html)$/.test(text)
        if (!root && NEVER.test(text)) return
        rules.push({ text: text.replaceAll(":where(", ":is("), root, weight: weigh(one), layer, conditions, declarations, order: rules.length, needs: subjectClass(one) })
      }),
    ).processSync(rule.selector)
  }
  const walk = (box: Container<ChildNode>, layer: string | null, conditions: Condition[]) => {
    box.each((node) => {
      if (node.type === "rule") return addRule(node, layer, conditions)
      if (node.type !== "atrule") return
      const at = node as AtRule
      const prefix = layer ? `${layer}.` : ""
      if (at.name === "layer") {
        if (at.nodes) walk(at as Container<ChildNode>, known(prefix + (at.params || `anonymous-${layers.length}`)), conditions)
        else at.params.split(",").forEach((name) => known(prefix + name.trim()))
      } else if (at.name === "property") {
        const read = (prop: string) => at.nodes?.flatMap((d) => (d.type === "decl" && d.prop === prop ? [d.value] : []))[0]
        registered[at.params] = { inherits: read("inherits") === "true", initial: read("initial-value") }
      } else if (at.name === "supports" && at.nodes) walk(at as Container<ChildNode>, layer, conditions)
      else if ((at.name === "media" || at.name === "container") && at.nodes) walk(at as Container<ChildNode>, layer, [...conditions, [at.name, at.params]])
    })
  }
  walk(postcss.parse(css) as unknown as Container<ChildNode>, null, [])
  const rank = (layer: string | null) => (layer === null ? layers.length : layers.indexOf(layer))
  rules.sort((a, b) => rank(a.layer) - rank(b.layer) || byWeight(a.weight, b.weight) || a.order - b.order)
  const byClass = new Map<string, SheetRule[]>()
  rules.forEach((rule, i) => {
    rule.order = i
    if (rule.needs) byClass.set(rule.needs, [...(byClass.get(rule.needs) ?? []), rule])
  })
  return { rules, registered, matches: new WeakMap(), byClass, open: rules.filter((r) => !r.needs) }
}

const px = (v: string) => (/r?em$/.test(v) ? parseFloat(v) * 16 : parseFloat(v))
export function holds([kind, query]: Condition, env: Environment): boolean {
  return query.split(/\s*,\s*/).some((part) => {
    if (/print|hover|pointer|forced-colors|prefers-contrast|orientation|scripting|height/.test(part)) return false
    if (/prefers-reduced-motion/.test(part)) return !/no-preference/.test(part)
    if (/prefers-color-scheme/.test(part)) return part.includes(env.scheme)
    const width = kind === "media" ? env.viewport : env.container
    let ok = true
    for (const m of part.matchAll(/(min|max)-width:\s*([\d.]+\w+)/g)) ok &&= m[1] === "min" ? width >= px(m[2]!) : width <= px(m[2]!)
    for (const m of part.matchAll(/width\s*(>=|<=|<|>)\s*([\d.]+\w+)/g)) {
      const x = px(m[2]!)
      ok &&= m[1] === ">=" ? width >= x : m[1] === "<=" ? width <= x : m[1] === "<" ? width < x : width > x
    }
    return /^not\b/.test(part.trim()) ? !ok : ok
  })
}

export function matching(sheet: StyleSheet, el: Element, isRoot: boolean): SheetRule[] {
  let found = sheet.matches.get(el)
  if (found) return found
  const classes = (el.attribs.class ?? "").split(/\s+/)
  found = [...sheet.open, ...new Set(classes.flatMap((name) => sheet.byClass.get(name) ?? []))]
    .filter((rule) => (rule.root ? isRoot : (rule.test ??= tester(rule.text))(el)))
    .sort((a, b) => a.order - b.order)
  sheet.matches.set(el, found)
  return found
}
function tester(text: string): (el: Element) => boolean {
  try {
    return compile(text) as (el: Element) => boolean
  } catch {
    return () => false
  }
}
