import { words } from "./expand"
import { length } from "./value"

/** A grid column: a share of what is left, a width in px, or as wide as its content (up to `cap`). */
export type Track = { fr: number } | { px: number } | { cap: number | null }

export function tracksOf(template: string, width: number): Track[] {
  if (!template || template === "none") return [{ fr: 1 }]
  const flat = template.replace(/repeat\((\d+),\s*((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g, (_, n: string, one: string) => Array(Number(n)).fill(one.trim()).join(" "))
  return words(flat).map((word) => {
    const fr = /([\d.]+)fr/.exec(word)
    if (fr) return { fr: parseFloat(fr[1]!) }
    const fit = /^fit-content\((.*)\)$/.exec(word)
    if (fit) return { cap: length(fit[1], 16, width) }
    const n = length(word, 16, width)
    return n === null ? { cap: null } : { px: n }
  })
}
/** The width of each column in px; `null` where only the content can tell. */
export function widthsOf(tracks: Track[], width: number, gap: number): (number | null)[] {
  if (tracks.some((t) => "cap" in t)) return tracks.map((t) => ("px" in t ? t.px : null))
  const free = width - gap * (tracks.length - 1) - tracks.reduce((n, t) => n + ("px" in t ? t.px : 0), 0)
  const shares = tracks.reduce((n, t) => n + ("fr" in t ? t.fr : 0), 0)
  return tracks.map((t) => ("px" in t ? t.px : "fr" in t ? (free * t.fr) / shares : null))
}
