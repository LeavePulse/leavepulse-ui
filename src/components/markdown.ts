/*
 * A light Markdown reader for chat text: what an assistant writes, read the
 * moment it arrives. Pure functions into a small tree, which LpMarkdown draws
 * with Vue (no HTML strings, so nothing in the text can become markup).
 *
 * Blocks: paragraphs, headings, lists (ordered, unordered, nested), quotes,
 * fenced code, rules and pipe tables. Inline: **bold**, *italic*,
 * ***both***, ~~struck~~, `code`, [links](url), <autolinks>, bare http(s)
 * URLs and mentions; with `underline`, __underlined__ as Discord has it.
 *
 * Streaming: text cut off mid-way is read as the writer means it, not as
 * literal marks. With `streaming`, at the very end of the text an unclosed
 * code fence is a code block so far, an unclosed `code`, **bold** or *italic*
 * runs to the end, and a half-written link shows its words without the
 * brackets. Anywhere else, and once the text is complete, unclosed marks are
 * plain text, as Markdown has them.
 */

import { CODE_EXTENSIONS, type CodeLang } from "./codeHighlight"

export type MdInline =
  | { t: "text"; v: string }
  | { t: "strong" | "em" | "del" | "u"; c: MdInline[] }
  | { t: "code"; v: string }
  | { t: "link"; href: string; c: MdInline[]; auto?: boolean }
  | { t: "mention"; v: string }
  | { t: "br" }

export type MdBlock =
  | { t: "p"; c: MdInline[] }
  | { t: "h"; level: number; c: MdInline[] }
  | { t: "list"; ordered: boolean; start: number; tight: boolean; items: MdBlock[][] }
  | { t: "quote"; c: MdBlock[] }
  | { t: "code"; lang: string; v: string; open: boolean }
  | { t: "hr" }
  | { t: "table"; align: ("left" | "center" | "right" | null)[]; head: MdInline[][]; rows: MdInline[][][] }

export interface MarkdownOptions {
  /** The text may still be growing: read a cut-off end as meant. */
  streaming?: boolean
  /** A single line break inside a paragraph is a break (chat), not a space (documents). Default true. */
  breaks?: boolean
  /** What a mention looks like, matched where a word starts; false for none. Default `@name`. */
  mention?: RegExp | false
  /** `__words__` is underlined, as Discord writes it, instead of bold. */
  underline?: boolean
}

export const DEFAULT_MENTION = /@[\p{L}\p{N}_][\p{L}\p{N}_.-]*/u

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)[^`]*$/
const HEADING = /^ {0,3}(#{1,6})(?:\s+(.*?))?\s*$/
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/
const QUOTE = /^ {0,3}>\s?(.*)$/
const ITEM = /^( {0,12})([-*+]|\d{1,9}[.)])(?:\s+(.*))?$/
const TABLE_RULE = /^ {0,3}\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/

function cells(line: string): string[] {
  let row = line.trim()
  if (row.startsWith("|")) row = row.slice(1)
  if (row.endsWith("|") && !row.endsWith("\\|")) row = row.slice(0, -1)
  const out: string[] = []
  let cell = ""
  for (let k = 0; k < row.length; k++) {
    const c = row[k]!
    if (c === "\\" && row[k + 1] === "|") {
      cell += "|"
      k++
    } else if (c === "|") {
      out.push(cell.trim())
      cell = ""
    } else cell += c
  }
  out.push(cell.trim())
  return out
}

function tableStarts(lines: string[], i: number): boolean {
  const head = lines[i]
  const rule = lines[i + 1]
  return !!head && !!rule && head.includes("|") && TABLE_RULE.test(rule) && rule.includes("-") && cells(head).length === cells(rule).length
}

const isBlank = (line: string) => !line.trim()

function startsBlock(line: string): boolean {
  return FENCE.test(line) || (HEADING.test(line) && /^ {0,3}#{1,6}(\s|$)/.test(line)) || RULE.test(line) || QUOTE.test(line) || ITEM.test(line)
}

/** Reads `text` into blocks. */
export function parseMarkdown(text: string, options: MarkdownOptions = {}): MdBlock[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n")
  return blocks(lines, options, true)
}

function blocks(lines: string[], options: MarkdownOptions, tail: boolean): MdBlock[] {
  const out: MdBlock[] = []
  let i = 0
  const lastLine = () => {
    let k = lines.length - 1
    while (k >= 0 && isBlank(lines[k]!)) k--
    return k
  }
  const end = lastLine()
  /* Inline text that reaches the end of the whole text, while it is still coming. */
  const live = (to: number) => !!options.streaming && tail && to >= end
  while (i < lines.length) {
    const line = lines[i]!
    if (isBlank(line)) {
      i++
      continue
    }
    const fence = FENCE.exec(line)
    if (fence) {
      const mark = fence[1]!
      const body: string[] = []
      let j = i + 1
      let closed = false
      for (; j < lines.length; j++) {
        const l = lines[j]!
        if (new RegExp(`^ {0,3}${mark[0] === "`" ? "`" : "~"}{${mark.length},}\\s*$`).test(l)) {
          closed = true
          break
        }
        body.push(l)
      }
      out.push({ t: "code", lang: (fence[2] ?? "").toLowerCase(), v: body.join("\n"), open: !closed })
      i = closed ? j + 1 : j
      continue
    }
    const heading = HEADING.exec(line)
    if (heading && /^ {0,3}#{1,6}(\s|$)/.test(line)) {
      out.push({ t: "h", level: heading[1]!.length, c: inline((heading[2] ?? "").replace(/\s+#+$/, ""), options, live(i)) })
      i++
      continue
    }
    if (RULE.test(line)) {
      out.push({ t: "hr" })
      i++
      continue
    }
    if (QUOTE.test(line)) {
      const inner: string[] = []
      while (i < lines.length && QUOTE.test(lines[i]!)) inner.push(QUOTE.exec(lines[i++]!)![1]!)
      out.push({ t: "quote", c: blocks(inner, options, tail && i > end) })
      continue
    }
    if (tableStarts(lines, i)) {
      const align = cells(lines[i + 1]!).map((c) => (c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : c.startsWith(":") ? "left" : null))
      const head = cells(line).map((c) => inline(c, options))
      const rows: MdInline[][][] = []
      let j = i + 2
      while (j < lines.length && !isBlank(lines[j]!) && lines[j]!.includes("|") && !startsBlock(lines[j]!)) {
        const row = cells(lines[j]!)
        rows.push(head.map((_, k) => inline(row[k] ?? "", options)))
        j++
      }
      out.push({ t: "table", align, head, rows })
      i = j
      continue
    }
    const item = ITEM.exec(line)
    if (item) {
      const r = list(lines, i, options, tail, end)
      out.push(r.block)
      i = r.next
      continue
    }
    const para: string[] = [line.trim()]
    let j = i + 1
    while (j < lines.length && !isBlank(lines[j]!) && !startsBlock(lines[j]!) && !tableStarts(lines, j)) para.push(lines[j++]!.trim())
    out.push({ t: "p", c: inline(para.join("\n"), options, live(j - 1)) })
    i = j
  }
  return out
}

function list(lines: string[], from: number, options: MarkdownOptions, tail: boolean, end: number) {
  const first = ITEM.exec(lines[from]!)!
  const indent = first[1]!.length
  const ordered = /\d/.test(first[2]!)
  const start = ordered ? parseInt(first[2]!, 10) : 1
  const items: string[][] = []
  const offsets: number[] = []
  let tight = true
  let i = from
  let sawBlank = false
  while (i < lines.length) {
    const line = lines[i]!
    const m = ITEM.exec(line)
    if (m && m[1]!.length === indent && /\d/.test(m[2]!) === ordered) {
      if (sawBlank && items.length) tight = false
      sawBlank = false
      const contentAt = m[1]!.length + m[2]!.length + 1
      items.push([m[3] ?? ""])
      offsets.push(contentAt)
      i++
      continue
    }
    if (isBlank(line)) {
      sawBlank = true
      i++
      continue
    }
    const lead = line.length - line.trimStart().length
    if (lead > indent) {
      if (sawBlank) tight = false
      sawBlank = false
      const at = offsets[offsets.length - 1]!
      items[items.length - 1]!.push(line.slice(Math.min(lead, at)))
      i++
      continue
    }
    if (!sawBlank && !startsBlock(line)) {
      items[items.length - 1]!.push(line.trim())
      i++
      continue
    }
    break
  }
  const next = i
  const reachesEnd = next > end
  return {
    block: {
      t: "list" as const,
      ordered,
      start,
      tight,
      items: items.map((body, k) => blocks(body, options, tail && reachesEnd && k === items.length - 1)),
    },
    next,
  }
}

const PUNCT = /[!-/:-@[-`{-~]/
const WORD = /[\p{L}\p{N}]/u
const SPACE = /\s/
const URL_AT = /^https?:\/\/[^\s<>]*[^\s<>.,:;"')\]!?*_~]/

/* Where `delim` closes a run opened at `from`, skipping code spans and escapes; -1 if it does not. */
function findClose(s: string, from: number, delim: string): number {
  for (let i = from; i < s.length; i++) {
    const ch = s[i]!
    if (ch === "\\") {
      i++
      continue
    }
    if (ch === "`") {
      const run = /^`+/.exec(s.slice(i))![0]
      const close = s.indexOf(run, i + run.length)
      if (close !== -1) {
        i = close + run.length - 1
        continue
      }
    }
    if (s.startsWith(delim, i) && i > from && !SPACE.test(s[i - 1]!)) {
      if (delim[0] === "_" && WORD.test(s[i + delim.length] ?? "")) continue
      if (delim.length === 1 && s[i + 1] === delim) {
        i++
        continue
      }
      return i
    }
  }
  return -1
}

/* The `]` matching the `[` at `from`, by depth; -1 if none. */
function closeBracket(s: string, from: number): number {
  let depth = 0
  for (let i = from; i < s.length; i++) {
    const ch = s[i]
    if (ch === "\\") i++
    else if (ch === "[") depth++
    else if (ch === "]" && --depth === 0) return i
  }
  return -1
}

/* The `)` matching the `(` at `from`, so an address may hold balanced parentheses (a Wikipedia link); -1 if none. */
function closeParen(s: string, from: number): number {
  let depth = 0
  for (let i = from; i < s.length; i++) {
    const ch = s[i]
    if (ch === "\\") i++
    else if (ch === "(") depth++
    else if (ch === ")" && --depth === 0) return i
    else if (ch === "\n") return -1
  }
  return -1
}

/** Reads inline marks. `live`: this text is the end of a text still arriving. */
export function inline(s: string, options: MarkdownOptions = {}, live = false): MdInline[] {
  const out: MdInline[] = []
  const mention = options.mention === undefined ? DEFAULT_MENTION : options.mention
  const breaks = options.breaks ?? true
  let text = ""
  const flush = () => {
    if (text) out.push({ t: "text", v: text })
    text = ""
  }
  const push = (node: MdInline) => {
    flush()
    out.push(node)
  }
  let i = 0
  while (i < s.length) {
    const ch = s[i]!
    const prev = i > 0 ? s[i - 1]! : ""
    if (ch === "\\" && i + 1 < s.length && PUNCT.test(s[i + 1]!)) {
      text += s[i + 1]
      i += 2
      continue
    }
    if (ch === "\n") {
      if (breaks) push({ t: "br" })
      else text += " "
      i++
      continue
    }
    if (ch === "`") {
      const run = /^`+/.exec(s.slice(i))![0]
      const close = s.indexOf(run, i + run.length)
      if (close !== -1 && s[close + run.length] !== "`") {
        let v = s.slice(i + run.length, close)
        if (/^ .* $/.test(v) && v.trim()) v = v.slice(1, -1)
        push({ t: "code", v })
        i = close + run.length
        continue
      }
      if (live && close === -1) {
        push({ t: "code", v: s.slice(i + run.length) })
        break
      }
      text += run
      i += run.length
      continue
    }
    if ((ch === "*" || ch === "_") && s[i + 1] === ch && s[i + 2] === ch && s[i + 3] && !SPACE.test(s[i + 3]!) && !(ch === "_" && WORD.test(prev))) {
      const close = findClose(s, i + 3, ch.repeat(3))
      if (close !== -1) {
        const body = inline(s.slice(i + 3, close), options)
        push(ch === "_" && options.underline ? { t: "u", c: [{ t: "em", c: body }] } : { t: "strong", c: [{ t: "em", c: body }] })
        i = close + 3
        continue
      }
    }
    if (ch === "*" || ch === "_" || ch === "~") {
      const double = s[i + 1] === ch
      const delim = ch === "~" ? (double ? "~~" : "") : double ? ch + ch : ch
      const after = s[i + delim.length] ?? ""
      const intraword = ch === "_" && WORD.test(prev)
      if (delim && after && !SPACE.test(after) && !intraword) {
        const close = findClose(s, i + delim.length, delim)
        const kind = ch === "~" ? "del" : delim.length === 2 ? (ch === "_" && options.underline ? "u" : "strong") : "em"
        if (close !== -1) {
          push({ t: kind, c: inline(s.slice(i + delim.length, close), options) })
          i = close + delim.length
          continue
        }
        if (live) {
          push({ t: kind, c: inline(s.slice(i + delim.length).replace(/[*_~]+$/, ""), options, true) })
          break
        }
      }
      text += delim || ch
      i += (delim || ch).length
      continue
    }
    if (ch === "[") {
      const close = closeBracket(s, i)
      if (close !== -1 && s[close + 1] === "(") {
        const end = closeParen(s, close + 1)
        if (end !== -1) {
          const href = s.slice(close + 2, end).trim().split(/\s+/)[0] ?? ""
          push({ t: "link", href, c: inline(s.slice(i + 1, close), options) })
          i = end + 1
          continue
        }
        if (live) {
          out.push(...(flush(), inline(s.slice(i + 1, close), options)))
          break
        }
      }
      if (live && close === -1) {
        out.push(...(flush(), inline(s.slice(i + 1), options, true)))
        break
      }
      text += ch
      i++
      continue
    }
    if (ch === "<") {
      const m = /^<(https?:\/\/[^\s<>]+|mailto:[^\s<>]+)>/.exec(s.slice(i))
      if (m) {
        push({ t: "link", href: m[1]!, c: [{ t: "text", v: m[1]!.replace(/^mailto:/, "") }], auto: true })
        i += m[0].length
        continue
      }
    }
    if ((ch === "h" || ch === "H") && !WORD.test(prev)) {
      const m = URL_AT.exec(s.slice(i))
      if (m) {
        push({ t: "link", href: m[0], c: [{ t: "text", v: m[0] }], auto: true })
        i += m[0].length
        continue
      }
    }
    if (mention && !WORD.test(prev)) {
      const re = new RegExp(mention.source, mention.flags.replace(/[gy]/g, "") + "y")
      re.lastIndex = i
      const m = re.exec(s)
      if (m && m[0]) {
        push({ t: "mention", v: m[0] })
        i += m[0].length
        continue
      }
    }
    text += ch
    i++
  }
  flush()
  return out
}

/** The words of inline nodes, without marks: a link's or mention's text for a slot or an aria label. */
export function inlineText(nodes: readonly MdInline[]): string {
  return nodes
    .map((n) => (n.t === "text" || n.t === "code" || n.t === "mention" ? n.v : n.t === "br" ? "\n" : "c" in n ? inlineText(n.c) : ""))
    .join("")
}

/** A link's address if it is safe to follow (http, https, mailto, tel, a path or an anchor); null for anything else (`javascript:`). */
export function safeHref(href: string): string | null {
  const h = href.trim()
  if (!h) return null
  if (/^(https?:|mailto:|tel:)/i.test(h)) return h
  if (/^[a-z][a-z0-9+.-]*:/i.test(h)) return null
  return h
}

/** A fenced block's language as LpCodeBlock names it, or undefined when the kit has no highlighter for it. */
export function codeLangOf(lang: string): CodeLang | undefined {
  const l = lang.toLowerCase()
  const alias: Record<string, string> = {
    typescript: "ts", tsx: "ts", javascript: "js", jsx: "js", mjs: "js", sh: "bash", shell: "bash", zsh: "bash", console: "bash",
    py: "python", rs: "rust", yml: "yaml", htm: "html", xml: "html", vue: "html", svg: "html",
  }
  const name = alias[l] ?? l
  return name in CODE_EXTENSIONS ? (name as CodeLang) : undefined
}
