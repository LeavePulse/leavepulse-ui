import type { Element } from "domhandler"
import { holds, matching, type Environment, type SheetRule, type StyleSheet } from "./cascade"
import { CORNERS, SIDES, expand, words } from "./expand"
import { Lru } from "./lru"
import { color, length, resolveVars, type Rgba } from "./value"

export interface Edge {
  width: number
  style: string
  color: Rgba
}
export interface Computed {
  vars: Record<string, string>
  raw: Record<string, string>
  display: string
  hidden: boolean
  absolute: boolean
  fontFamily: string
  fontSize: number
  fontWeight: string
  fontStyle: string
  lineHeight: number
  lineRatio: number | null
  letterSpacing: number
  textAlign: string
  textTransform: string
  nowrap: boolean
  pre: boolean
  underline: boolean
  /** Taken whole by one press, where the mail app can: `select-all`. */
  whole: boolean
  color: string
  background: Rgba | null
  image: boolean
  /** The shadow in plain numbers and colours; empty when there is none. */
  shadow: string
  padding: number[]
  margin: (number | "auto")[]
  border: (Edge | null)[]
  radius: number[]
  rowGap: number
  columnGap: number
  width: number | null
  widthShare: string | null
  height: number | null
  fullHeight: boolean
  maxWidth: number | null
  grow: number
  column: boolean
  align: string
  justify: string
  grid: string
}

const INLINE = new Set("a abbr b br code em i img kbd mark s small span strong sub sup svg time u".split(" "))
const NEVER = new Set("script style template head title meta link noscript".split(" "))
const TAG: Record<string, Record<string, string>> = { strong: { "font-weight": "700" }, b: { "font-weight": "700" }, em: { "font-style": "italic" }, i: { "font-style": "italic" }, u: { "text-decoration-line": "underline" } }
const inlineStyles = new Lru<string, [string, string][]>(500)

function inlineOf(style: string): [string, string][] {
  return inlineStyles.take(style, () =>
    style
      .split(/;(?![^(]*\))/)
      .map((d): [string, string] => {
        const at = d.indexOf(":")
        return [d.slice(0, at).trim().toLowerCase(), d.slice(at + 1).replace(/!important/i, "").trim()]
      })
      .filter(([prop, value]) => prop && value),
  )
}

/** The values of a theme's variables, with a key that says when two are the same. */
export interface ThemeVars {
  key: string
  values: Record<string, string>
}
// Letters of one kind share their markup, so an element under the same parent with the same rules is worked out once.
const roots = new WeakMap<StyleSheet, Lru<string, Computed>>()
const children = new WeakMap<Computed, Lru<string, Computed>>()

export function compute(sheet: StyleSheet, el: Element, parent: Computed | null, env: Environment, theme: ThemeVars): Computed {
  const rules = matching(sheet, el, !parent)
  const key = `${el.name}|${rules.map((r) => r.order).join()}|${el.attribs.style ?? ""}|${env.scheme}|${env.viewport}|${env.container}|${parent ? "" : theme.key}`
  let known = parent ? children.get(parent) : roots.get(sheet)
  if (!known) {
    known = new Lru(parent ? 200 : 32)
    if (parent) children.set(parent, known)
    else roots.set(sheet, known)
  }
  return known.take(key, () => workOut(sheet, rules, el, parent, env, theme.values))
}

function workOut(sheet: StyleSheet, rules: SheetRule[], el: Element, parent: Computed | null, env: Environment, theme: Record<string, string>): Computed {
  const vars: Record<string, string> = Object.create(parent?.vars ?? null)
  const raw: Record<string, string> = {}
  const firm = new Set<string>()
  const pending: [string, string, boolean][] = []
  const put = (prop: string, value: string, important: boolean) => {
    if (!prop.startsWith("--")) return void pending.push([prop, value, important])
    if (firm.has(prop) && !important) return
    vars[prop] = value
    if (important) firm.add(prop)
  }
  for (const rule of rules) if (rule.conditions.every((c) => holds(c, env))) for (const [p, v, i] of rule.declarations) put(p, v, i)
  if (!parent) Object.assign(vars, theme)
  if (el.attribs.style) for (const [p, v] of inlineOf(el.attribs.style)) put(p, v, false)
  const get = (name: string) => {
    const p = sheet.registered[name]
    const value = p && !p.inherits && !Object.hasOwn(vars, name) ? p.initial : vars[name]
    return value === "initial" ? p?.initial : value
  }
  for (const [prop, value, important] of pending) {
    const text = resolveVars(value, get)
    if (text === null) continue
    for (const [p, v] of expand(prop, text.trim())) {
      if (firm.has(p) && !important) continue
      raw[p] = v
      if (important) firm.add(p)
    }
  }
  for (const [p, v] of Object.entries(TAG[el.name] ?? {})) raw[p] ??= v
  return read(raw, vars, el, parent, env)
}

function read(raw: Record<string, string>, vars: Record<string, string>, el: Element, parent: Computed | null, env: Environment): Computed {
  const own = (prop: string) => (raw[prop] === undefined || raw[prop] === "inherit" || raw[prop] === "unset" ? undefined : raw[prop])
  const base = parent?.fontSize ?? 16
  const fontSize = length(own("font-size"), base, base) ?? base
  const len = (prop: string, against = 0) => length(own(prop), fontSize, against)
  const ink = own("color")
  const text = ink && color(ink, parent?.color ?? "#000000") ? (/currentcolor/i.test(ink) ? (parent?.color ?? "#000000") : ink) : (parent?.color ?? "#000000")
  const line = own("line-height")
  const ratio = line === undefined ? (parent?.lineRatio ?? (parent ? null : 1.5)) : /^(calc\()?[\d./ *]+\)?$/.test(line) ? length(line) : null
  const lineHeight = ratio !== null ? ratio * fontSize : line === undefined ? parent!.lineHeight : (length(line, fontSize, fontSize) ?? fontSize * 1.5)
  const width = own("width")
  const height = own("height")
  const white = own("white-space")
  const weight = own("font-weight")
  return {
    vars,
    raw,
    display: NEVER.has(el.name) ? "none" : (own("display") ?? (INLINE.has(el.name) ? "inline" : "block")),
    hidden: own("visibility") === "hidden" || own("opacity") === "0",
    absolute: /absolute|fixed/.test(own("position") ?? ""),
    fontFamily: own("font-family") ?? parent?.fontFamily ?? "sans-serif",
    fontSize,
    fontWeight: weight === "bold" || weight === "bolder" ? "700" : weight === "normal" ? "400" : (weight ?? parent?.fontWeight ?? "400"),
    fontStyle: own("font-style") ?? parent?.fontStyle ?? "normal",
    lineHeight,
    lineRatio: ratio,
    letterSpacing: own("letter-spacing") ? (len("letter-spacing") ?? 0) : (parent?.letterSpacing ?? 0),
    textAlign: own("text-align") ?? parent?.textAlign ?? "start",
    textTransform: own("text-transform") ?? parent?.textTransform ?? "none",
    nowrap: white ? white === "nowrap" || white === "pre" : (parent?.nowrap ?? false),
    pre: white ? white.startsWith("pre") : (parent?.pre ?? false),
    underline: /underline/.test(own("text-decoration-line") ?? ""),
    whole: (own("user-select") ?? own("-webkit-user-select") ?? (parent?.whole ? "all" : "")) === "all",
    color: text,
    background: color(own("background-color"), text),
    image: /gradient|url\(/.test(own("background-image") ?? "") && !/var\(--tw/.test(own("background-image") ?? ""),
    shadow: shadowOf(own("box-shadow"), fontSize, text),
    padding: SIDES.map((s) => Math.max(0, len(`padding-${s}`, env.container) ?? 0)),
    margin: SIDES.map((s) => (own(`margin-${s}`) === "auto" ? "auto" : (len(`margin-${s}`, env.container) ?? 0))),
    border: SIDES.map((s) => {
      const style = own(`border-${s}-style`) ?? "none"
      const w = /none|hidden/.test(style) ? 0 : (len(`border-${s}-width`) ?? 0)
      const tint = color(own(`border-${s}-color`) ?? "currentcolor", text)
      return w && tint?.[3] ? { width: w, style, color: tint } : null
    }),
    radius: CORNERS.map((s) => len(`border-${s}-radius`, 200) ?? 0),
    rowGap: len("row-gap") ?? 0,
    columnGap: len("column-gap") ?? 0,
    width: width && /%$/.test(width) ? null : len("width", env.container),
    widthShare: width && /^[\d.]+%$/.test(width) ? width : null,
    height: height && /%|vh/.test(height) ? null : len("height"),
    fullHeight: height === "100%",
    maxWidth: len("max-width", env.container),
    grow: parseFloat(own("flex-grow") ?? "0") || 0,
    column: /column/.test(own("flex-direction") ?? ""),
    align: own("align-items") ?? "",
    justify: own("justify-content") ?? "",
    grid: own("grid-template-columns") ?? "none",
  }
}

function shadowOf(value: string | undefined, em: number, ink: string): string {
  if (!value || value === "none") return ""
  const layers = value.split(/,(?![^(]*\))/).flatMap((layer) => {
    const bits = words(layer)
    const sizes = bits.map((b) => length(b, em)).filter((n) => n !== null)
    const tint = bits.map((b) => (length(b, em) === null && b !== "inset" ? color(b, ink) : null)).find(Boolean)
    if (!tint?.[3] || !sizes.some(Boolean)) return []
    const paint = `rgba(${tint.slice(0, 3).map(Math.round).join()},${Math.round(tint[3] * 1000) / 1000})`
    return [`${bits.includes("inset") ? "inset " : ""}${sizes.map((n) => (n ? `${Math.round(n * 10) / 10}px` : "0")).join(" ")} ${paint}`]
  })
  return layers.join(",")
}
