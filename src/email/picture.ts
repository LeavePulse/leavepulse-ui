import type { Resvg as Rasteriser } from "@resvg/resvg-js"
import type { ChildNode, Element } from "domhandler"
import { createHash } from "node:crypto"
import { escape, type Ground, type States } from "./emit"
import { Lru } from "./lru"
import { color, contrastOf, darkened, hex, over, type Rgba } from "./value"

/** A picture the letter shows. Attach it under its `cid`, or put it on your own address. */
export interface EmailImage {
  cid: string
  filename: string
  contentType: string
  content: Uint8Array
  width: number
  height: number
}
const drawn = new Lru<string, EmailImage>(300)
// Only shapes: nothing that could name a file or an address for the rasteriser to open.
const SHAPES = new Set("svg g path rect circle ellipse line polyline polygon defs clippath mask lineargradient radialgradient stop title desc".split(" "))
const CASED: Record<string, string> = { viewbox: "viewBox", clippath: "clipPath", lineargradient: "linearGradient", radialgradient: "radialGradient", clippathunits: "clipPathUnits", gradientunits: "gradientUnits", gradienttransform: "gradientTransform", maskunits: "maskUnits", preserveaspectratio: "preserveAspectRatio" }

function print(node: ChildNode): string {
  if (node.type !== "tag" || !SHAPES.has((node as Element).name.toLowerCase())) return ""
  const el = node as Element
  const name = CASED[el.name] ?? el.name
  const attributes = Object.entries(el.attribs)
    .filter(([key, value]) => !/^(on|xlink:|xmlns|href|style|class)/.test(key) && !/url\((?!["']?#)/i.test(value))
    .map(([key, value]) => ` ${CASED[key] ?? key}="${escape(value)}"`)
    .join("")
  return `<${name}${attributes}>${el.children.map(print).join("")}</${name}>`
}

export function imageOf(content: Uint8Array, contentType: string, width: number, height: number): EmailImage {
  const cid = createHash("sha256").update(content).digest("hex").slice(0, 12)
  return { cid, filename: `${cid}.${contentType.split("/")[1]?.replace("svg+xml", "svg") ?? "png"}`, contentType, content, width, height }
}

export function drawIcon(el: Element, s: States, ground: Ground, Resvg: typeof Rasteriser, add: (image: EmailImage) => string, warn: (text: string) => void): string {
  const px = (v: string | undefined) => (v && /^[\d.]+(px)?$/.test(v) ? parseFloat(v) : v?.endsWith("em") ? parseFloat(v) * s.light.fontSize : null)
  const width = Math.min(600, Math.max(1, Math.round(s.light.width ?? px(el.attribs.width) ?? s.light.fontSize)))
  const height = Math.min(600, Math.max(1, Math.round(s.light.height ?? px(el.attribs.height) ?? width)))
  const inner = el.children.map(print).join("")
  const box = el.attribs.viewbox ?? el.attribs.viewBox ?? `0 0 ${width} ${height}`
  const label = el.attribs["aria-label"] ?? ""
  const draw = (tint: Rgba, under: Rgba, plate: boolean) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${escape(box)}"${el.attribs.fill ? ` fill="${escape(el.attribs.fill)}"` : ""}${el.attribs.stroke ? ` stroke="${escape(el.attribs.stroke)}"` : ""}>${inner}</svg>`.replace(/currentcolor/gi, hex(tint))
    const back = plate ? hex(under) : ""
    return add(drawn.take(`${svg}|${back}`, () => imageOf(new Resvg(svg, { fitTo: { mode: "width", value: width * 2 }, background: back || undefined, font: { loadSystemFonts: false } }).render().asPng(), "image/png", width, height)))
  }
  const day = over(color(s.light.color) ?? [0, 0, 0, 1], ground.light)
  const night = over(color(s.dark.color) ?? [255, 255, 255, 1], ground.dark)
  // Gmail darkens a light message by itself but leaves pictures alone.
  const lost = contrastOf(day, darkened(ground.light)) < 2.5
  if (lost && label) warn(`The icon "${label}" keeps its light background when a mail app darkens the message by itself.`)
  const src = draw(day, ground.light, lost)
  // With both sizes given, a browser that shows no pictures draws its broken-picture mark; a decoration then leaves nothing.
  const img = `<img src="${src}" width="${width}"${label ? ` height="${height}"` : ""} alt="${escape(label)}" style="display:block;border:0;outline:none;text-decoration:none">`
  return hex(day) === hex(night) ? img : `<picture><source srcset="${draw(night, ground.dark, false)}" media="(prefers-color-scheme:dark)">${img}</picture>`
}
