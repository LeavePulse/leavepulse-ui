import { parseColor, type Rgb } from "../components/color"
import type { ColorTokens } from "./tokens"

function luminance({ r, g, b }: Rgb): number {
  const lin = (n: number) => {
    const x = n / 255
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** What WCAG asks of small text. */
export const READABLE = 4.5

export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => ({
  r: Math.round(a.r + (b.r - a.r) * t),
  g: Math.round(a.g + (b.g - a.g) * t),
  b: Math.round(a.b + (b.b - a.b) * t),
  a: 1,
})

const over = (top: Rgb, under: Rgb): Rgb => mixRgb(under, top, top.a)

/**
 * How much ink, in percent, the brand needs as the colour of words. None where
 * it reads on the theme's surfaces, plain or under its own soft fill or a
 * pointer; where it does not (a mid blue on white), only as much as it takes.
 * A colour that cannot be read out of a string leaves the brand alone.
 */
export function brandInk({ brand, brandSoft, ink, surface, surfaceRaised, surfaceSoft }: ColorTokens): number {
  const [from, to, soft] = [parseColor(brand), parseColor(ink), parseColor(brandSoft)]
  const grounds = [surface, surfaceRaised, surfaceSoft].map((one) => parseColor(one)).filter((one): one is Rgb => !!one && one.a === 1)
  if (!from || !to || !soft || !grounds.length) return 0
  const fills = grounds.flatMap((one) => [one, over(soft, one), over({ ...to, a: 0.05 }, one)])
  for (let share = 0; share < 100; share += 4) {
    const text = mixRgb(from, to, share / 100)
    if (fills.every((fill) => contrast(fill, text) >= READABLE)) return share
  }
  return 100
}
