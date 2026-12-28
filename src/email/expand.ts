import { color } from "./value"

export const SIDES = ["top", "right", "bottom", "left"] as const
export const CORNERS = ["top-left", "top-right", "bottom-right", "bottom-left"] as const
const LOGICAL: Record<string, string> = { "inline-start": "left", "inline-end": "right", "block-start": "top", "block-end": "bottom" }
type Pair = [prop: string, value: string]

/** Splits on spaces that are not inside brackets. */
export function words(value: string): string[] {
  const out: string[] = []
  let depth = 0
  let word = ""
  for (const ch of value.trim()) {
    if (ch === "(") depth++
    if (ch === ")") depth--
    if (/\s/.test(ch) && !depth) {
      if (word) out.push(word)
      word = ""
    } else word += ch
  }
  if (word) out.push(word)
  return out
}
function four(value: string): string[] {
  const [a = "", b = a, c = a, d = b] = words(value)
  return [a, b, c, d]
}

/** A declaration as the physical longhands the layout reads. */
export function expand(prop: string, value: string): Pair[] {
  let m: RegExpExecArray | null
  if (prop === "padding" || prop === "margin") return four(value).map((v, i) => [`${prop}-${SIDES[i]}`, v])
  if ((m = /^(padding|margin)-(inline|block)$/.exec(prop))) {
    const [a = "", b = a] = words(value)
    return m[2] === "inline" ? [[`${m[1]}-left`, a], [`${m[1]}-right`, b]] : [[`${m[1]}-top`, a], [`${m[1]}-bottom`, b]]
  }
  if ((m = /^(padding|margin|border)-(inline-start|inline-end|block-start|block-end)(-width|-style|-color)?$/.exec(prop))) return expand(`${m[1]}-${LOGICAL[m[2]!]}${m[3] ?? ""}`, value)
  if ((m = /^border-(inline|block)(-width|-style|-color)?$/.exec(prop))) {
    const tail = m[2] ?? ""
    return (m[1] === "inline" ? ["left", "right"] : ["top", "bottom"]).flatMap((side) => expand(`border-${side}${tail}`, value))
  }
  if ((m = /^border-(width|style|color)$/.exec(prop))) {
    const part = m[1]
    return four(value).map((v, i) => [`border-${SIDES[i]}-${part}`, v])
  }
  if ((m = /^border(-top|-right|-bottom|-left)?$/.exec(prop))) {
    const bits = words(value)
    const style = bits.find((b) => /^(solid|dashed|dotted|none|hidden|double)$/.test(b)) ?? "none"
    const width = bits.find((b) => /^[\d.]|^calc/.test(b)) ?? "0"
    const tint = bits.find((b) => b !== style && b !== width) ?? "currentcolor"
    return (m[1] ? [m[1].slice(1)] : [...SIDES]).flatMap((side): Pair[] => [[`border-${side}-width`, width], [`border-${side}-style`, style], [`border-${side}-color`, tint]])
  }
  if (prop === "border-radius") return four(value.split("/")[0]!).map((v, i) => [`border-${CORNERS[i]}-radius`, v])
  if (prop === "background") return [["background-color", words(value).find((v) => color(v, "#000")) ?? "transparent"], ["background-image", /gradient|url\(/.test(value) ? value : "none"]]
  if (prop === "gap") {
    const [a = "", b = a] = words(value)
    return [["row-gap", a], ["column-gap", b]]
  }
  if (prop === "flex") return [["flex-grow", value === "none" || value === "initial" ? "0" : value === "auto" ? "1" : words(value)[0]!]]
  if (prop === "text-decoration") return [["text-decoration-line", words(value)[0] ?? "none"]]
  return [[prop, value]]
}
