import parse, { type Node } from "postcss-value-parser"
import { Lru } from "./lru"

export type Rgba = readonly [number, number, number, number]

const NAMED: Record<string, string> = { white: "#ffffff", black: "#000000", transparent: "#00000000", red: "#ff0000", green: "#008000", blue: "#0000ff", gray: "#808080", grey: "#808080" }
const colors = new Lru<string, Rgba | null>(2000)
const lengths = new Lru<string, number>(4000)

/** Replaces every `var()` in a value; `null` when one has neither a value nor a fallback. */
export function resolveVars(value: string, get: (name: string) => string | undefined, depth = 0): string | null {
  if (!value.includes("var(")) return value
  if (depth > 20) return null
  const tree = parse(value)
  let missing = false
  tree.walk((node) => {
    if (node.type !== "function" || node.value !== "var") return
    const comma = node.nodes.findIndex((n) => n.type === "div" && n.value === ",")
    const raw = get(node.nodes[0]?.value ?? "") ?? (comma >= 0 ? parse.stringify(node.nodes.slice(comma + 1)).trim() : null)
    const resolved = raw === null ? null : resolveVars(raw, get, depth + 1)
    if (resolved === null) missing = true
    const word = node as unknown as { type: string; value: string; nodes?: Node[] }
    word.type = "word"
    word.value = resolved ?? ""
    word.nodes = undefined
    return false
  })
  return missing ? null : tree.toString()
}

function args(node: { nodes: Node[] }): Node[][] {
  const out: Node[][] = [[]]
  for (const child of node.nodes) {
    if (child.type === "div" && child.value === ",") out.push([])
    else out[out.length - 1]!.push(child)
  }
  return out
}

function mixSide(nodes: Node[], current: string | undefined): [Rgba | null, number | null] {
  const share = nodes.find((n) => n.type === "word" && n.value.endsWith("%"))
  return [color(parse.stringify(nodes.filter((n) => n !== share)).trim(), current), share ? parseFloat(share.value) / 100 : null]
}

function readColor(text: string, current: string | undefined): Rgba | null {
  let s = text.trim().toLowerCase()
  if (!s) return null
  if (s === "currentcolor") return current ? color(current) : null
  s = NAMED[s] ?? s
  if (s.startsWith("#")) {
    let h = s.slice(1)
    if (h.length < 6) h = [...h].map((c) => c + c).join("")
    const at = (i: number) => parseInt(h.slice(i, i + 2), 16)
    return [at(0), at(2), at(4), h.length === 8 ? at(6) / 255 : 1]
  }
  const node = parse(s).nodes[0]
  if (node?.type !== "function") return null
  if (/^rgba?$/.test(node.value)) {
    const n = node.nodes.filter((x) => x.type === "word").map((x) => (x.value.endsWith("%") ? parseFloat(x.value) / 100 : parseFloat(x.value)))
    return n.length < 3 ? null : [n[0]!, n[1]!, n[2]!, n[3] ?? 1]
  }
  if (node.value !== "color-mix") return null
  const parts = args(node)
  if (parts.length < 3) return null
  const [a, first] = mixSide(parts[1]!, current)
  const [b, second] = mixSide(parts[2]!, current)
  if (!a || !b) return null
  const pa = first ?? (second === null ? 0.5 : 1 - second)
  const pb = second ?? 1 - pa
  const sum = pa + pb
  const alpha = (a[3] * pa + b[3] * pb) / sum
  if (!alpha) return [0, 0, 0, 0]
  const mix = (i: 0 | 1 | 2) => (a[i] * a[3] * pa + b[i] * b[3] * pb) / sum / alpha
  return [mix(0), mix(1), mix(2), alpha * Math.min(1, sum)]
}

export function color(text: string | undefined, current?: string): Rgba | null {
  if (!text) return null
  const key = /currentcolor/i.test(text) ? `${text}|${current}` : text
  const known = colors.get(key)
  return known !== undefined ? known : colors.set(key, readColor(text, current))
}

/** The solid colour `top` shows on `base`: Word-based Outlook has no alpha. */
export function over(top: Rgba, base: Rgba): Rgba {
  if (top[3] >= 1) return top
  const mix = (i: 0 | 1 | 2) => top[i] * top[3] + base[i] * (1 - top[3])
  return [mix(0), mix(1), mix(2), 1]
}

export const hex = (c: Rgba): string =>
  `#${c.slice(0, 3).map((n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0")).join("")}`

function luminance(c: Rgba): number {
  const f = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
}
export function contrastOf(a: Rgba, b: Rgba): number {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
/** Roughly what a mail app that darkens a light message by itself makes of a background. */
export function darkened(c: Rgba): Rgba {
  const max = Math.max(c[0], c[1], c[2])
  const min = Math.min(c[0], c[1], c[2])
  const shift = 255 - max - min
  const f = (v: number) => Math.max(18, Math.min(255, v + shift))
  return [f(c[0]), f(c[1]), f(c[2]), 1]
}

function sum(nodes: Node[], em: number, base: number): number {
  const parts: (number | string)[] = []
  for (const node of nodes) {
    if (node.type === "space" || node.type === "comment") continue
    if (node.type === "function") {
      const v = args(node).map((a) => sum(a, em, base))
      parts.push(node.value === "min" ? Math.min(...v) : node.value === "max" ? Math.max(...v) : node.value === "clamp" ? Math.max(v[0]!, Math.min(v[1]!, v[2]!)) : node.value === "calc" || node.value === "" ? v[0]! : NaN)
    } else if (/^[-+*/]$/.test(node.value)) parts.push(node.value)
    else parts.push(unit(node.value, em, base))
  }
  const terms = [Number(parts[0])]
  for (let i = 1; i < parts.length; i += 2) {
    const next = Number(parts[i + 1])
    const last = terms.length - 1
    if (parts[i] === "*") terms[last]! *= next
    else if (parts[i] === "/") terms[last]! /= next
    else terms.push(parts[i] === "-" ? -next : next)
  }
  return terms.reduce((a, b) => a + b, 0)
}
function unit(word: string, em: number, base: number): number {
  const m = /^(-?[\d.]+(?:e[+-]?\d+)?)([a-z%]*)$/i.exec(word)
  if (!m) return NaN
  const n = parseFloat(m[1]!)
  const scale: Record<string, number> = { "": 1, px: 1, rem: 16, em, "%": base / 100, pt: 4 / 3, ch: em * 0.55 }
  return n * (scale[m[2]!.toLowerCase()] ?? NaN)
}
/** A CSS length in px, `null` when it cannot be told without a layout. */
export function length(text: string | undefined, em = 16, base = 0): number | null {
  if (!text) return null
  const n = lengths.take(`${text}|${em}|${base}`, () => sum(parse(text.trim()).nodes, em, base))
  return Number.isFinite(n) ? n : null
}
