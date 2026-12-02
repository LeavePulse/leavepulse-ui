// Minecraft formatted text: reading the three markups a server's files use
// (legacy § codes, & codes with &#rrggbb, MiniMessage tags) into styled runs
// for a preview, and changing a selection of the source in the same markup.
//
// Edits work on the source, never by rebuilding the whole string: what the
// reader does not know (a <click>, a <hover>, a <papi:...> placeholder, an
// unknown & code) stays exactly where it was.

/** `legacy`: § codes (hex as §x§r§r§g§g§b§b). `ampersand`: & codes and &#rrggbb. `minimessage`: Adventure's tags. */
export type McMarkup = "legacy" | "ampersand" | "minimessage"

export type McDecoration = "bold" | "italic" | "underlined" | "strikethrough" | "obfuscated"

export const MC_DECORATIONS: readonly McDecoration[] = ["bold", "italic", "underlined", "strikethrough", "obfuscated"]

export interface McStyle {
  /** "#rrggbb", lower case. */
  color?: string
  bold?: boolean
  italic?: boolean
  underlined?: boolean
  strikethrough?: boolean
  obfuscated?: boolean
}

/** A piece of the text with one style, and where it sits in the source. */
export interface McRun {
  text: string
  style: McStyle
  /** Source offsets [from, to). */
  from: number
  to: number
  /** A tag the reader does not draw (click, hover, a placeholder): shown as written. */
  raw?: boolean
}

export interface McNamedColor {
  name: string
  /** The legacy code character, 0-9 a-f. */
  code: string
  hex: string
}

/** The sixteen named colours, in code order. */
export const MC_COLORS: readonly McNamedColor[] = [
  { name: "black", code: "0", hex: "#000000" },
  { name: "dark_blue", code: "1", hex: "#0000aa" },
  { name: "dark_green", code: "2", hex: "#00aa00" },
  { name: "dark_aqua", code: "3", hex: "#00aaaa" },
  { name: "dark_red", code: "4", hex: "#aa0000" },
  { name: "dark_purple", code: "5", hex: "#aa00aa" },
  { name: "gold", code: "6", hex: "#ffaa00" },
  { name: "gray", code: "7", hex: "#aaaaaa" },
  { name: "dark_gray", code: "8", hex: "#555555" },
  { name: "blue", code: "9", hex: "#5555ff" },
  { name: "green", code: "a", hex: "#55ff55" },
  { name: "aqua", code: "b", hex: "#55ffff" },
  { name: "red", code: "c", hex: "#ff5555" },
  { name: "light_purple", code: "d", hex: "#ff55ff" },
  { name: "yellow", code: "e", hex: "#ffff55" },
  { name: "white", code: "f", hex: "#ffffff" },
]

const DECO_CODE: Record<McDecoration, string> = { obfuscated: "k", bold: "l", strikethrough: "m", underlined: "n", italic: "o" }
const CODE_DECO: Record<string, McDecoration> = { k: "obfuscated", l: "bold", m: "strikethrough", n: "underlined", o: "italic" }

const HEX6 = /^[0-9a-f]{6}$/i

/** "#rgb", "#rrggbb", "rrggbb" or a colour name → "#rrggbb"; anything else undefined. */
export function mcColorHex(value: string): string | undefined {
  const v = value.trim().toLowerCase()
  const named = MC_COLORS.find((c) => c.name === v || (v === "grey" && c.name === "gray") || (v === "dark_grey" && c.name === "dark_gray"))
  if (named) return named.hex
  const h = v.startsWith("#") ? v.slice(1) : v
  if (HEX6.test(h)) return `#${h}`
  if (/^[0-9a-f]{3}$/.test(h)) return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`
  return undefined
}

const sameStyle = (a: McStyle, b: McStyle) =>
  a.color === b.color && MC_DECORATIONS.every((d) => !!a[d] === !!b[d])

/** Appends one source character (or several, for an escape) of text, merging with the last run. */
function pushText(runs: McRun[], ch: string, style: McStyle, from: number, to: number) {
  const last = runs[runs.length - 1]
  // Only runs whose characters are one source character each merge: an escape or a
  // <newline> keeps a run of its own, so offsets inside a run stay plain arithmetic.
  const plain = (r: McRun) => r.to - r.from === r.text.length
  if (last && !last.raw && plain(last) && to - from === ch.length && last.to === from && sameStyle(last.style, style)) {
    last.text += ch
    last.to = to
  } else {
    runs.push({ text: ch, style: { ...style }, from, to })
  }
}

/* --- legacy and ampersand --- */

function readLegacy(source: string, markup: "legacy" | "ampersand"): McRun[] {
  return readLegacyState(source, markup).runs
}

/** The runs, and the style in force at the end (what text appended there would get). */
function readLegacyState(source: string, markup: "legacy" | "ampersand"): { runs: McRun[]; end: McStyle } {
  const mark = markup === "legacy" ? "§" : "&"
  const runs: McRun[] = []
  let style: McStyle = {}
  let i = 0
  while (i < source.length) {
    const ch = source[i]!
    if (ch === mark && i + 1 < source.length) {
      const code = source[i + 1]!.toLowerCase()
      // &#rrggbb
      if (markup === "ampersand" && code === "#" && HEX6.test(source.slice(i + 2, i + 8))) {
        style = { color: `#${source.slice(i + 2, i + 8).toLowerCase()}` }
        i += 8
        continue
      }
      // §x§r§r§g§g§b§b
      if (code === "x") {
        let hex = ""
        let j = i + 2
        while (hex.length < 6 && source[j] === mark && /[0-9a-f]/i.test(source[j + 1] ?? "")) {
          hex += source[j + 1]!.toLowerCase()
          j += 2
        }
        if (hex.length === 6) {
          style = { color: `#${hex}` }
          i = j
          continue
        }
      }
      const named = MC_COLORS.find((c) => c.code === code)
      if (named) {
        // A colour code clears the decorations, as the game does.
        style = { color: named.hex }
        i += 2
        continue
      }
      const deco = CODE_DECO[code]
      if (deco) {
        style = { ...style, [deco]: true }
        i += 2
        continue
      }
      if (code === "r") {
        style = {}
        i += 2
        continue
      }
    }
    pushText(runs, ch, style, i, i + 1)
    i += 1
  }
  return { runs, end: style }
}

/* --- MiniMessage --- */

const DECO_ALIAS: Record<string, McDecoration> = {
  bold: "bold", b: "bold",
  italic: "italic", i: "italic", em: "italic",
  underlined: "underlined", u: "underlined",
  strikethrough: "strikethrough", st: "strikethrough",
  obfuscated: "obfuscated", obf: "obfuscated",
}

interface Frame {
  /** What a closing tag names to end it: "color", a decoration, "gradient", "rainbow". */
  group: string
  color?: string
  deco?: [McDecoration, boolean]
  /** A gradient's stops, or "rainbow"; its cells are coloured when it ends. */
  spread?: string[] | "rainbow"
  cells?: number[]
}

interface Cell {
  ch: string
  from: number
  to: number
  style: McStyle
  raw?: boolean
}

/** One tag's parts: `<gradient:#f00:'#00f'>` → ["gradient", "#f00", "#00f"]; quotes kept out. */
function tagParts(body: string): string[] {
  const parts: string[] = []
  let cur = ""
  let quote = ""
  for (const ch of body) {
    if (quote) {
      if (ch === quote) quote = ""
      else cur += ch
    } else if (ch === "'" || ch === '"') quote = ch
    else if (ch === ":") {
      parts.push(cur)
      cur = ""
    } else cur += ch
  }
  parts.push(cur)
  return parts
}

/** Where the tag opened at `start` ends (the index after `>`), or -1. Quoted arguments may hold `>`. */
function tagEnd(source: string, start: number): number {
  let quote = ""
  for (let j = start + 1; j < source.length; j++) {
    const ch = source[j]!
    if (quote) {
      if (ch === "\\") j++
      else if (ch === quote) quote = ""
    } else if (ch === "'" || ch === '"') quote = ch
    else if (ch === "<") return -1
    else if (ch === ">") return j + 1
  }
  return -1
}

function lerpHex(a: string, b: string, t: number): string {
  const ch = (i: number) => {
    const x = parseInt(a.slice(i, i + 2), 16)
    const y = parseInt(b.slice(i, i + 2), 16)
    return Math.round(x + (y - x) * t).toString(16).padStart(2, "0")
  }
  return `#${ch(1)}${ch(3)}${ch(5)}`
}

/** The colour of cell `i` of `n` across `stops` (two or more "#rrggbb"). */
export function mcGradientAt(stops: readonly string[], i: number, n: number): string {
  if (stops.length === 1 || n <= 1) return stops[0]!
  const t = (i / (n - 1)) * (stops.length - 1)
  const k = Math.min(Math.floor(t), stops.length - 2)
  return lerpHex(stops[k]!, stops[k + 1]!, t - k)
}

function rainbowAt(i: number, n: number): string {
  const h = (i / Math.max(n, 1)) * 6
  const x = Math.round(255 * (1 - Math.abs((h % 2) - 1)))
  const rgb = [[255, x, 0], [x, 255, 0], [0, 255, x], [0, x, 255], [x, 0, 255], [255, 0, x]][Math.floor(h) % 6]!
  return `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`
}

/** The frame a tag opens, or null for a tag the reader does not draw. */
function frameOf(parts: string[]): Frame | null {
  const name = parts[0]!.toLowerCase()
  const neg = name.startsWith("!")
  const bare = neg ? name.slice(1) : name
  const deco = DECO_ALIAS[bare]
  if (deco) return { group: deco, deco: [deco, !neg && parts[1]?.toLowerCase() !== "false"] }
  if (neg) return null
  if (name === "color" || name === "colour" || name === "c") {
    const hex = parts[1] ? mcColorHex(parts[1]) : undefined
    return hex ? { group: "color", color: hex } : null
  }
  const direct = mcColorHex(name)
  if (direct && (name.startsWith("#") || !/^[0-9a-f]{3,6}$/.test(name))) return { group: "color", color: direct }
  if (name === "gradient") {
    const stops = parts.slice(1).map(mcColorHex).filter((h): h is string => !!h)
    return { group: "gradient", spread: stops.length ? (stops.length === 1 ? [stops[0]!, stops[0]!] : stops) : ["#ffffff", "#000000"], cells: [] }
  }
  if (name === "rainbow") return { group: "rainbow", spread: "rainbow", cells: [] }
  return null
}

function closingGroup(name: string): string | null {
  const n = name.toLowerCase()
  if (DECO_ALIAS[n.replace(/^!/, "")]) return DECO_ALIAS[n.replace(/^!/, "")]!
  if (n === "color" || n === "colour" || n === "c" || mcColorHex(n)) return "color"
  if (n === "gradient" || n === "rainbow") return n
  return null
}

function readMiniMessage(source: string): McRun[] {
  const cells: Cell[] = []
  let stack: Frame[] = []

  const finish = (f: Frame) => {
    if (!f.cells?.length) return
    const n = f.cells.length
    f.cells.forEach((ci, k) => {
      cells[ci]!.style.color = f.spread === "rainbow" ? rainbowAt(k, n) : mcGradientAt(f.spread!, k, n)
    })
  }

  const addText = (ch: string, from: number, to: number) => {
    const style: McStyle = {}
    let spreader: Frame | undefined
    for (const f of stack) {
      if (f.color) {
        style.color = f.color
        spreader = undefined
      }
      if (f.spread) spreader = f
      if (f.deco) style[f.deco[0]] = f.deco[1] || undefined
    }
    if (spreader) spreader.cells!.push(cells.length)
    cells.push({ ch, from, to, style })
  }

  let i = 0
  while (i < source.length) {
    const ch = source[i]!
    if (ch === "\\" && (source[i + 1] === "<" || source[i + 1] === "\\")) {
      addText(source[i + 1]!, i, i + 2)
      i += 2
      continue
    }
    if (ch === "<") {
      const end = tagEnd(source, i)
      if (end > 0) {
        const body = source.slice(i + 1, end - 1)
        if (body.startsWith("/")) {
          const group = closingGroup(tagParts(body.slice(1))[0]!)
          if (group) {
            const at = stack.map((f) => f.group).lastIndexOf(group)
            if (at >= 0) {
              stack.slice(at).forEach(finish)
              stack = stack.slice(0, at)
            }
            i = end
            continue
          }
        } else {
          const parts = tagParts(body)
          const name = parts[0]!.toLowerCase()
          if (name === "reset") {
            stack.forEach(finish)
            stack = []
            i = end
            continue
          }
          if (name === "newline" || name === "br") {
            addText("\n", i, end)
            i = end
            continue
          }
          const frame = frameOf(parts)
          if (frame) {
            stack.push(frame)
            i = end
            continue
          }
        }
        // Not drawn here: shown as written, and kept as written.
        cells.push({ ch: source.slice(i, end), from: i, to: end, style: {}, raw: true })
        i = end
        continue
      }
    }
    addText(ch, i, i + 1)
    i += 1
  }
  stack.forEach(finish)

  const runs: McRun[] = []
  for (const c of cells) {
    if (c.raw) runs.push({ text: c.ch, style: {}, from: c.from, to: c.to, raw: true })
    else pushText(runs, c.ch, c.style, c.from, c.to)
  }
  return runs
}

/** The source read into styled runs, in order; tags not drawn come as `raw` runs. */
export function readMcText(source: string, markup: McMarkup): McRun[] {
  return markup === "minimessage" ? readMiniMessage(source) : readLegacy(source, markup)
}

/** The text a player sees, without any markup (raw tags kept as written). */
export function mcPlainText(source: string, markup: McMarkup): string {
  return readMcText(source, markup).map((r) => r.text).join("")
}

/* --- the selection's style, and changing it --- */

export interface McSelection {
  from: number
  to: number
}

export type McEdit =
  | { kind: "color"; color: string }
  | { kind: "gradient"; stops: string[] }
  | { kind: "decoration"; decoration: McDecoration; on: boolean }
  | { kind: "clear" }

/** What the selection looks like, for a toolbar: a colour shared by all of it, and each decoration on all of it. */
export interface McSelectionStyle {
  /** The one colour of the selected text; undefined when none is set, "mixed" when it varies. */
  color?: string | "mixed"
  decorations: Record<McDecoration, boolean>
}

/** The selected text characters with their style (raw tags left out). */
function selectedCells(runs: McRun[], sel: McSelection): { ch: string; style: McStyle }[] {
  const out: { ch: string; style: McStyle }[] = []
  for (const r of runs) {
    if (r.raw || r.to <= sel.from || r.from >= sel.to) continue
    if (r.to - r.from !== r.text.length) {
      // One character written longer (an escape, a <newline>): in or out as a whole.
      if (r.from >= sel.from && r.to <= sel.to) out.push({ ch: r.text, style: r.style })
      continue
    }
    for (let k = 0; k < r.text.length; k++) {
      const pos = r.from + k
      if (pos >= sel.from && pos < sel.to) out.push({ ch: r.text[k]!, style: r.style })
    }
  }
  return out
}

/** The style of the selection; an empty one reads the character before the caret. */
export function mcSelectionStyle(source: string, markup: McMarkup, sel: McSelection): McSelectionStyle {
  const runs = readMcText(source, markup)
  let cells = selectedCells(runs, sel)
  if (!cells.length) {
    const before = [...runs].reverse().find((r) => !r.raw && r.from < Math.max(sel.from, 1))
    cells = before ? [{ ch: "", style: before.style }] : []
  }
  const decorations = Object.fromEntries(MC_DECORATIONS.map((d) => [d, cells.length > 0 && cells.every((c) => !!c.style[d])])) as Record<McDecoration, boolean>
  const colors = new Set(cells.map((c) => c.style.color))
  const color = colors.size === 1 ? [...colors][0] : colors.size > 1 ? "mixed" : undefined
  return { color, decorations }
}

/** Moves the selection's ends off the middle of a code, a tag or an escape. */
export function snapMcSelection(source: string, markup: McMarkup, sel: McSelection): McSelection {
  const runs = readMcText(source, markup)
  const cuts = new Set<number>([0, source.length])
  for (const r of runs) {
    cuts.add(r.from)
    cuts.add(r.to)
    if (!r.raw && r.to - r.from === r.text.length) for (let k = r.from; k <= r.to; k++) cuts.add(k)
  }
  const sorted = [...cuts].sort((a, b) => a - b)
  const from = [...sorted].reverse().find((c) => c <= sel.from) ?? 0
  const to = sorted.find((c) => c >= sel.to) ?? source.length
  return { from, to: Math.max(from, to) }
}

function apply(style: McStyle, edit: McEdit, color?: string): McStyle {
  if (edit.kind === "clear") return {}
  if (edit.kind === "decoration") return { ...style, [edit.decoration]: edit.on || undefined }
  return { ...style, color: color ?? (edit.kind === "color" ? edit.color : undefined) }
}

/** The codes that set `style` from scratch in a legacy markup. */
export function mcLegacyCodes(style: McStyle, markup: "legacy" | "ampersand"): string {
  const m = markup === "legacy" ? "§" : "&"
  let out = ""
  if (style.color) {
    const named = MC_COLORS.find((c) => c.hex === style.color)
    if (named) out += m + named.code
    else if (markup === "ampersand") out += `&${style.color}`
    else out += `${m}x${[...style.color.slice(1)].map((d) => m + d).join("")}`
  } else out += `${m}r`
  for (const d of MC_DECORATIONS) if (style[d]) out += m + DECO_CODE[d]
  return out
}

/** A run of codes at the end of a string, with no text after them. */
const DEAD_LEGACY = /(?:§x(?:§[0-9a-f]){6}|§[0-9a-fk-or])+$/i
const DEAD_AMPERSAND = /(?:&#[0-9a-f]{6}|&[0-9a-fk-or])+$/i

function editLegacy(source: string, markup: "legacy" | "ampersand", sel: McSelection, edit: McEdit): { source: string; selection: McSelection } {
  const runs = readLegacy(source, markup)
  const cells = selectedCells(runs, sel)
  const textCells = cells.filter((c) => c.ch !== "\n")
  let k = 0
  const styled = cells.map((c) => {
    if (c.ch === "\n") return { ch: c.ch, style: c.style }
    const color = edit.kind === "gradient" ? mcGradientAt(edit.stops, k++, textCells.length) : undefined
    return { ch: c.ch, style: apply(c.style, edit, color) }
  })
  let piece = ""
  let last: McStyle | null = null
  for (const c of styled) {
    if (!last || !sameStyle(last, c.style)) {
      piece += mcLegacyCodes(c.style, markup)
      last = c.style
    }
    piece += c.ch
  }
  // What followed the selection keeps the style it had.
  const after = sel.to < source.length ? mcLegacyCodes(readLegacyState(source.slice(0, sel.to), markup).end, markup) : ""
  const needAfter = after && !(last && sameStyle(last, readLegacyState(source.slice(0, sel.to), markup).end))
  // The piece opens with a colour or a reset, which clears every code written
  // right before it: those are dead, so they go rather than lengthen the line.
  let head = source.slice(0, sel.from)
  if (piece.startsWith(markup === "legacy" ? "§" : "&")) head = head.replace(markup === "legacy" ? DEAD_LEGACY : DEAD_AMPERSAND, "")
  const next = head + piece + (needAfter ? after : "") + source.slice(sel.to)
  return { source: next, selection: { from: head.length, to: head.length + piece.length } }
}

/** Removes the style tags of `groups` that open and close inside `slice`; others stay as written. */
function stripPairs(slice: string, groups: (g: string) => boolean): string {
  const tags: { from: number; to: number; group: string; close: boolean }[] = []
  for (let i = 0; i < slice.length; i++) {
    if (slice[i] === "\\") {
      i++
      continue
    }
    if (slice[i] !== "<") continue
    const end = tagEnd(slice, i)
    if (end < 0) continue
    const body = slice.slice(i + 1, end - 1)
    const close = body.startsWith("/")
    const parts = tagParts(close ? body.slice(1) : body)
    const group = close ? closingGroup(parts[0]!) : frameOf(parts)?.group ?? null
    if (group && groups(group)) tags.push({ from: i, to: end, group, close })
    i = end - 1
  }
  const drop = new Set<number>()
  const open: number[] = []
  tags.forEach((t, idx) => {
    if (!t.close) return void open.push(idx)
    const at = open.map((o) => tags[o]!.group).lastIndexOf(t.group)
    if (at < 0) return
    drop.add(open[at]!)
    drop.add(idx)
    open.splice(at, 1)
  })
  let out = ""
  let pos = 0
  tags.forEach((t, idx) => {
    if (!drop.has(idx)) return
    out += slice.slice(pos, t.from)
    pos = t.to
  })
  return out + slice.slice(pos)
}

const COLOR_GROUPS = (g: string) => g === "color" || g === "gradient" || g === "rainbow"

function editMiniMessage(source: string, sel: McSelection, edit: McEdit): { source: string; selection: McSelection } {
  let slice = source.slice(sel.from, sel.to)
  let piece: string
  if (edit.kind === "clear") {
    piece = stripPairs(slice, (g) => COLOR_GROUPS(g) || (MC_DECORATIONS as readonly string[]).includes(g))
  } else if (edit.kind === "decoration") {
    slice = stripPairs(slice, (g) => g === edit.decoration)
    piece = edit.on ? `<${edit.decoration}>${slice}</${edit.decoration}>` : `<${edit.decoration}:false>${slice}</${edit.decoration}>`
  } else {
    slice = stripPairs(slice, COLOR_GROUPS)
    if (edit.kind === "gradient") piece = `<gradient:${edit.stops.join(":")}>${slice}</gradient>`
    else {
      const tag = MC_COLORS.find((c) => c.hex === edit.color)?.name ?? edit.color
      piece = `<${tag}>${slice}</${tag}>`
    }
  }
  return { source: source.slice(0, sel.from) + piece + source.slice(sel.to), selection: { from: sel.from, to: sel.from + piece.length } }
}

/**
 * Changes the selected part of the source and nothing else: legacy markups write
 * the selection's codes again and put back the style the text after it had;
 * MiniMessage wraps it in a tag (dropping the same kind of tags paired inside it).
 * The selection is snapped off codes and tags first; an empty one changes nothing.
 */
export function editMcText(source: string, markup: McMarkup, selection: McSelection, edit: McEdit): { source: string; selection: McSelection } {
  const sel = snapMcSelection(source, markup, selection)
  if (sel.from >= sel.to) return { source, selection: sel }
  return markup === "minimessage" ? editMiniMessage(source, sel, edit) : editLegacy(source, markup, sel, edit)
}
