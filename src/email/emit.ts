import type { Computed } from "./style"
import { color, hex, over, type Rgba } from "./value"

export type Css = Record<string, string | number | null | undefined>
/** One element in the four renders a letter carries: light, dark, phone, narrow phone. */
export interface States {
  light: Computed
  dark: Computed
  phone: Computed
  narrow: Computed
}
export interface Ground {
  light: Rgba
  dark: Rgba
}
export interface Look {
  css: Css
  dark: Css
  phone: Css
}

export const escape = (s: string): string => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")
export const PHONE = 480
export const NARROW = 359
const round = (n: number) => Math.round(n * 10) / 10
export const px = (n: number): string => (n ? `${round(n)}px` : "0")

/** Collects the few rules that cannot live in a `style` attribute: the dark theme and the phone. */
export class HeadStyles {
  private readonly dark = new Map<string, string>()
  private readonly phone = new Map<string, string>()
  private readonly narrow = new Map<string, string>()
  private name(map: Map<string, string>, rule: string, prefix: string): string {
    let name = map.get(rule)
    if (!name) map.set(rule, (name = `${prefix}${map.size + 1}`))
    return name
  }
  attributes(css: Css, { dark = {}, phone = {}, narrow = {} }: { dark?: Css; phone?: Css; narrow?: Css } = {}): string {
    const set = (v: Css[string]) => v !== null && v !== undefined && v !== ""
    const own = Object.entries(css).filter(([, v]) => set(v)).map(([k, v]) => `${k}:${v}`).join(";")
    const important = (from: Css) => Object.entries(from).filter(([k, v]) => set(v) && v !== css[k]).map(([k, v]) => `${k}:${v}!important`).join(";")
    const names = Object.entries(dark).filter(([k, v]) => set(v) && v !== css[k]).map(([k, v]) => this.name(this.dark, `${k}:${v}!important`, "d"))
    const small = important(phone)
    const tiny = important(narrow)
    if (small) names.push(this.name(this.phone, small, "m"))
    if (tiny) names.push(this.name(this.narrow, tiny, "n"))
    return `${names.length ? ` class="${names.join(" ")}"` : ""}${own ? ` style="${escape(own.replaceAll('"', "'"))}"` : ""}`
  }
  toString(): string {
    const print = (map: Map<string, string>) => [...map].map(([rule, name]) => `.${name}{${rule}}`).join("")
    const media = (query: string, rules: string) => (rules ? `@media (${query}){${rules}}` : "")
    return [
      media(`max-width:${PHONE}px`, print(this.phone)),
      media(`max-width:${NARROW}px`, print(this.narrow)),
      media("prefers-color-scheme:dark", print(this.dark)),
    ].join("")
  }
  /** The dark look for Outlook, which marks what it recoloured with attributes. */
  outlook(): string {
    const ink = (rule: string) => rule.startsWith("color")
    return [...this.dark].map(([rule, name]) => `[data-ogs${ink(rule) ? "c" : "b"}] .${name}{${rule}}`).join("")
  }
}

const ink = (c: Computed, ground: Rgba) => hex(over(color(c.color) ?? [0, 0, 0, 1], ground))

export function textLook(s: States, ground: Ground): Look {
  const c = s.light
  return {
    css: {
      "font-family": c.fontFamily,
      "font-size": px(c.fontSize),
      "line-height": px(Math.round(c.lineHeight)),
      "font-weight": c.fontWeight === "400" ? "normal" : c.fontWeight,
      color: ink(c, ground.light),
      "-webkit-user-select": c.whole ? "all" : null,
      "user-select": c.whole ? "all" : null,
      "font-style": c.fontStyle === "normal" ? null : c.fontStyle,
      "letter-spacing": c.letterSpacing ? `${Math.round(c.letterSpacing * 100) / 100}px` : null,
      "text-transform": c.textTransform === "none" ? null : c.textTransform,
      "white-space": c.pre ? "pre-wrap" : c.nowrap ? "nowrap" : null,
      "mso-line-height-rule": "exactly",
    },
    dark: { color: ink(s.dark, ground.dark) },
    phone: { "font-size": px(s.phone.fontSize), "line-height": px(Math.round(s.phone.lineHeight)) },
  }
}

const paint = (c: Computed, ground: Rgba) => (c.background?.[3] ? over(c.background, ground) : null)
const spacing = (sides: number[]) => {
  const [a = "", r = "", b = "", l = ""] = sides.map(px)
  return r !== l ? `${a} ${r} ${b} ${l}` : a !== b ? `${a} ${r} ${b}` : a !== r ? `${a} ${r}` : a
}
export const isBox = (s: States): boolean => !!(s.light.background?.[3] || s.light.border.some(Boolean))

export function boxLook(s: States, ground: Ground, flat = false): Look & { inner: Ground; any: boolean } {
  const c = s.light
  const light = paint(c, ground.light)
  const inner = { light: light ?? ground.light, dark: paint(s.dark, ground.dark) ?? ground.dark }
  const css: Css = {}
  const dark: Css = {}
  const phone: Css = {}
  if (light) {
    css["background-color"] = hex(inner.light)
    dark["background-color"] = hex(inner.dark)
  }
  if (c.padding.some(Boolean) || s.phone.padding.some(Boolean)) {
    css.padding = spacing(c.padding)
    phone.padding = spacing(s.phone.padding)
  }
  for (const [i, side] of ["top", "right", "bottom", "left"].entries()) {
    const edge = c.border[i]
    const night = s.dark.border[i]
    if (edge) css[`border-${side}`] = `${px(edge.width)} ${edge.style} ${hex(over(edge.color, inner.light))}`
    if (edge && night) dark[`border-${side}`] = `${px(night.width)} ${night.style} ${hex(over(night.color, inner.dark))}`
  }
  for (const set of [css, dark]) {
    const all = ["top", "right", "bottom", "left"].map((side) => set[`border-${side}`])
    if (!all[0] || all.some((v) => v !== all[0])) continue
    for (const side of ["top", "right", "bottom", "left"]) delete set[`border-${side}`]
    set.border = all[0]
  }
  if ((light || css.border) && c.radius.some(Boolean)) {
    const cap = c.height ? c.height / 2 : 999
    const corners = c.radius.map((r) => px(Math.min(r, cap)))
    css["border-radius"] = new Set(corners).size === 1 ? corners[0] : corners.join(" ")
  }
  // Gmail and Word drop it, so nothing may depend on it.
  if (!flat && c.shadow && (light || css.border)) {
    css["box-shadow"] = c.shadow
    dark["box-shadow"] = s.dark.shadow || "none"
  }
  return { css, dark, phone, inner, any: Object.keys(css).length > 0 }
}
