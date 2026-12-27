import { wordsOf, type LyricPiece } from "./lyricText"
import type { LyricBacking, LyricLine } from "./lyrics"

/*
 * Lyrics from TTML, the XML that carries words, voices, backing lines and
 * translations together. A file of its own: useLyrics loads it only when the
 * text is TTML.
 *
 * The text is read by a small scanner instead of the browser's XML parser, so
 * it works on a server too, follows no entity or link, and a broken file gives
 * the lines that could be read instead of none.
 */
interface Node {
  name: string
  attrs: Record<string, string>
  kids: (Node | string)[]
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }
const decode = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w{2,4}));/gi, (whole, dec, hex, name) => {
    if (name) return ENTITIES[name] ?? whole
    const code = dec ? Number(dec) : parseInt(hex, 16)
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ""
  })

const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[!?][^>]*>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g

function scan(source: string): Node {
  const root: Node = { name: "", attrs: {}, kids: [] }
  const open = [root]
  let at = 0
  const say = (text: string) => void (text && open.at(-1)!.kids.push(text))
  for (const token of source.matchAll(TOKEN)) {
    say(decode(source.slice(at, token.index)))
    at = token.index + token[0].length
    const [, data, closing, name, attrs, single] = token
    if (data !== undefined) say(data)
    if (!name) continue
    if (closing) {
      // A tag that was never opened is passed over; one left open ends with its parent.
      const from = open.map((node) => node.name).lastIndexOf(name)
      if (from > 0) open.length = from
      continue
    }
    const node: Node = { name, attrs: {}, kids: [] }
    for (const [, key, a, b] of attrs!.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.attrs[key!] = decode(a ?? b ?? "")
    open.at(-1)!.kids.push(node)
    if (!single) open.push(node)
  }
  say(decode(source.slice(at)))
  return root
}

/** `12.5`, `12.5s`, `500ms`, `1:02.5` or `01:02:03.5`, in seconds. */
export function ttmlTime(value: string | undefined): number | undefined {
  const text = value?.trim() ?? ""
  const unit = text.match(/^(\d+(?:\.\d+)?)(ms|s|m|h)?$/)
  if (unit) return Number(unit[1]) * { ms: 0.001, s: 1, m: 60, h: 3600 }[unit[2] ?? "s"]!
  if (!/^\d+(:\d+){1,2}(\.\d+)?$/.test(text)) return undefined
  return text.split(":").reduce((sum, part) => sum * 60 + Number(part), 0)
}

const isNode = (kid: Node | string): kid is Node => typeof kid !== "string"
const textOf = (node: Node): string => node.kids.map((kid) => (isNode(kid) ? textOf(kid) : kid)).join("")
const tidy = (text: string) => text.replace(/\s+/g, " ").trim()
function* every(node: Node, name: string): Generator<Node> {
  for (const kid of node.kids) {
    if (!isNode(kid)) continue
    if (kid.name.replace(/^.*:/, "") === name) yield kid
    yield* every(kid, name)
  }
}
const attr = (node: Node, name: string) => node.attrs[name] ?? Object.entries(node.attrs).find(([key]) => key.endsWith(`:${name}`))?.[1]

interface Extras {
  backing: LyricBacking[]
  translations: Record<string, string>
  roman?: string
}

/** The timed pieces of a line in order; what belongs beside the line goes to `extras`. */
function pieces(node: Node, extras: Extras, into: LyricPiece[] = []): LyricPiece[] {
  for (const kid of node.kids) {
    if (!isNode(kid)) {
      // A space between two spans ends a word; other loose text joins what stands before it.
      const last = into.at(-1)
      if (last) last.text += kid
      continue
    }
    const role = attr(kid, "role")
    const start = ttmlTime(attr(kid, "begin"))
    if (role === "x-bg") {
      const inner = pieces(kid, { backing: [], translations: {} })
      const backing = lineOf(kid, inner)
      if (backing.text) extras.backing.push(backing)
    } else if (role === "x-translation") extras.translations[attr(kid, "lang") ?? ""] = tidy(textOf(kid))
    else if (role === "x-roman") extras.roman = tidy(textOf(kid))
    else if (start !== undefined && !kid.kids.some(isNode)) {
      const end = ttmlTime(attr(kid, "end"))
      into.push({ text: textOf(kid), start, ...(end !== undefined && end >= start ? { end } : {}) })
    } else pieces(kid, extras, into)
  }
  return into
}

function lineOf(node: Node, timed: readonly LyricPiece[]): LyricBacking {
  const start = ttmlTime(attr(node, "begin")) ?? timed[0]?.start
  const end = ttmlTime(attr(node, "end")) ?? timed.at(-1)?.end
  const words = wordsOf(timed, end)
  const text = words.length ? words.map((word) => word.text + (word.joined ? "" : " ")).join("") : textOf({ ...node, kids: node.kids.filter((kid) => !isNode(kid) || !attr(kid, "role")) })
  return { text: tidy(text), ...(start === undefined ? {} : { start }), ...(end === undefined || end < (start ?? 0) ? {} : { end }), ...(words.length ? { words } : {}) }
}

/** TTML lyrics as lines. */
export function parseTtml(source: string): readonly LyricLine[] {
  const root = scan(source)
  /** What a voice is called; several singing together have no side of their own. */
  const voices = new Map<string, string | undefined>()
  for (const agent of every(root, "agent")) {
    const id = attr(agent, "id")
    const [name] = every(agent, "name")
    if (id) voices.set(id, attr(agent, "type") === "group" ? undefined : (name && tidy(textOf(name))) || id)
  }
  /* Translations may stand in the head, by the key of their line. */
  const beside = new Map<string, { translations: Record<string, string>; roman?: string }>()
  for (const [list, kind] of [["translation", "translations"], ["transliteration", "roman"]] as const) {
    for (const group of every(root, list)) {
      for (const text of every(group, "text")) {
        const key = attr(text, "for")
        if (!key) continue
        const found = beside.get(key) ?? { translations: {} }
        if (kind === "roman") found.roman = tidy(textOf(text))
        else found.translations[attr(group, "lang") ?? ""] = tidy(textOf(text))
        beside.set(key, found)
      }
    }
  }
  const lines: LyricLine[] = []
  for (const node of every(root, "p")) {
    const extras: Extras = { backing: [], translations: {}, ...structuredClone(beside.get(attr(node, "key") ?? "")) }
    const line = lineOf(node, pieces(node, extras))
    if (!line.text && !extras.backing.length) continue
    const agent = attr(node, "agent")
    const voice = agent && (voices.has(agent) ? voices.get(agent) : agent)
    lines.push({
      ...line,
      ...(voice ? { voice } : {}),
      ...(extras.backing.length ? { backing: extras.backing } : {}),
      ...(Object.keys(extras.translations).length ? { translations: extras.translations } : {}),
      ...(extras.roman ? { roman: extras.roman } : {}),
    })
  }
  return lines
}
