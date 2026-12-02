/*
 * The log viewer's reading tools, free of the component so their rules can be
 * tested alone: pattern search, time range, repeats, correlation ids, structured
 * payloads and what a selection exports as.
 */

/*
 * A pattern is typed by a person but runs over every line of a live stream, and
 * JavaScript cannot interrupt a running match. So the guard is in what may reach
 * the engine: a bounded pattern, none of the nested quantifiers that backtrack
 * catastrophically, a bounded length of text per line, and a time budget per
 * pass that stops starting new lines. A single match on one capped line is the
 * longest it can block.
 */
export const MAX_PATTERN_LENGTH = 200
export const MAX_MATCH_INPUT = 2000
export const MATCH_BUDGET_MS = 50
const NESTED_QUANTIFIER = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)\s*(?:[+*]|\{\d+,\d*\})/

export type PatternError = "too-long" | "unsafe" | "invalid"

export interface LogPattern {
  test(text: string): boolean
  ranges(text: string): [number, number][]
}

export function compilePattern(source: string): { pattern: LogPattern | null; error: PatternError | null } {
  if (source.length > MAX_PATTERN_LENGTH) return { pattern: null, error: "too-long" }
  if (NESTED_QUANTIFIER.test(source)) return { pattern: null, error: "unsafe" }
  let regex: RegExp
  try {
    regex = new RegExp(source, "giu")
  } catch {
    return { pattern: null, error: "invalid" }
  }
  const capped = (text: string) => (text.length > MAX_MATCH_INPUT ? text.slice(0, MAX_MATCH_INPUT) : text)
  return {
    error: null,
    pattern: {
      test(text) {
        regex.lastIndex = 0
        return regex.test(capped(text))
      },
      ranges(text) {
        const out: [number, number][] = []
        // matchAll starts from wherever the last `test` left the shared regex.
        regex.lastIndex = 0
        for (const match of capped(text).matchAll(regex)) {
          // A zero-width match highlights nothing.
          if (match[0]) out.push([match.index, match.index + match[0].length])
        }
        return out
      },
    },
  }
}

/** Positions of the rows the pattern finds, giving up once the budget is spent. */
export function patternPositions(
  rows: readonly { message: string; source?: string }[],
  pattern: LogPattern,
  now: () => number = () => performance.now(),
): number[] {
  const out: number[] = []
  const deadline = now() + MATCH_BUDGET_MS
  for (let i = 0; i < rows.length; i++) {
    if (now() > deadline) break
    const row = rows[i]
    if (pattern.test(row.message) || (row.source !== undefined && pattern.test(row.source))) out.push(i)
  }
  return out
}

/** Every occurrence of a plain term, case-insensitive. */
export function termRanges(text: string, term: string): [number, number][] {
  const needle = term.toLowerCase()
  if (!needle) return []
  const lower = text.toLowerCase()
  const out: [number, number][] = []
  for (let at = lower.indexOf(needle); at !== -1; at = lower.indexOf(needle, at + needle.length)) {
    out.push([at, at + needle.length])
  }
  return out
}

/** A line's time as epoch ms; a pre-formatted label ("12:03:05") has none. */
export function timeMs(time: number | string | undefined): number | null {
  if (time == null) return null
  if (typeof time === "number") return Number.isFinite(time) ? time : null
  if (/^\d+$/.test(time)) return Number(time)
  const parsed = Date.parse(time)
  return Number.isNaN(parsed) ? null : parsed
}

export interface LogTimeRange {
  from?: number | string
  to?: number | string
}

/**
 * Inclusive at both ends. A line with no readable time stays: most are the
 * continuation of the entry above (a stack frame), and hiding them would cut
 * the entries the range keeps in half.
 */
export function inTimeRange(time: number | string | undefined, range: LogTimeRange | undefined): boolean {
  if (!range) return true
  const at = timeMs(time)
  if (at === null) return true
  const from = timeMs(range.from)
  const to = timeMs(range.to)
  return (from === null || at >= from) && (to === null || at <= to)
}

/** The position of the row closest in time, -1 when none has a readable time. */
export function nearestByTime(rows: readonly { time?: number | string }[], target: number | string): number {
  const wanted = timeMs(target)
  if (wanted === null) return -1
  let best = -1
  let distance = Infinity
  rows.forEach((row, i) => {
    const at = timeMs(row.time)
    if (at === null) return
    const gap = Math.abs(at - wanted)
    if (gap < distance) {
      best = i
      distance = gap
    }
  })
  return best
}

const VOLATILE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|\b0x[0-9a-f]+\b|\b[0-9a-f]{16,}\b|\d+(?:\.\d+)*/gi

/** A message with its volatile parts (numbers, ids, hashes) blanked, so repeats compare equal. */
export function messageShape(message: string): string {
  return message.replace(VOLATILE, "#")
}

export interface RepeatRow<L> {
  line: L
  n: number
  count: number
}

/** Folds rows of the same level, source and shape into the first, wherever they sit. */
export function groupRepeats<L extends { message: string; level?: string; source?: string }>(
  rows: readonly { line: L; n: number }[],
): RepeatRow<L>[] {
  const groups = new Map<string, RepeatRow<L>>()
  for (const { line, n } of rows) {
    const key = [line.level ?? "", line.source ?? "", messageShape(line.message)].join("\0")
    const group = groups.get(key)
    if (group) group.count++
    else groups.set(key, { line, n, count: 1 })
  }
  return [...groups.values()]
}

export type LogIdKind = "trace" | "request" | "span" | "correlation"

export interface LogId {
  kind: LogIdKind
  value: string
  start: number
  end: number
}

const ID_PATTERN = /\b(trace|request|req|span|correlation|corr)[_-]?id["']?\s*[=:]\s*["']?([\w-]{6,})/gi
const ID_KINDS: Record<string, LogIdKind> = {
  trace: "trace",
  request: "request",
  req: "request",
  span: "span",
  correlation: "correlation",
  corr: "correlation",
}

/** The correlation ids a message carries, as `trace_id=abc` or `"requestId": "abc"`. */
export function findIds(message: string): LogId[] {
  const out: LogId[] = []
  for (const match of message.matchAll(ID_PATTERN)) {
    const value = match[2]
    const start = match.index + match[0].length - value.length
    out.push({ kind: ID_KINDS[match[1].toLowerCase()], value, start, end: start + value.length })
  }
  return out
}

export interface MessagePart {
  text: string
  hit: boolean
  id?: LogId
}

/** A message cut around its search hits and ids. An id wins where the two overlap. */
export function messageParts(message: string, hits: readonly [number, number][], ids: readonly LogId[]): MessagePart[] {
  const parts: MessagePart[] = []
  const plain = (from: number, to: number) => {
    let at = from
    for (const [start, end] of hits) {
      if (end <= at || start >= to) continue
      if (start > at) parts.push({ text: message.slice(at, start), hit: false })
      const stop = Math.min(end, to)
      parts.push({ text: message.slice(Math.max(start, at), stop), hit: true })
      at = stop
    }
    if (at < to) parts.push({ text: message.slice(at, to), hit: false })
  }
  let at = 0
  for (const id of ids) {
    plain(at, id.start)
    parts.push({ text: message.slice(id.start, id.end), hit: false, id })
    at = id.end
  }
  plain(at, message.length)
  return parts.length ? parts : [{ text: message, hit: false }]
}

/** The object or array a message holds, whole or after a text prefix; null when it holds none. */
export function structuredPayload(message: string): object | null {
  const start = message.search(/[{[]/)
  if (start < 0) return null
  try {
    const value: unknown = JSON.parse(message.slice(start))
    return typeof value === "object" && value !== null ? value : null
  } catch {
    return null
  }
}

export interface JsonRow {
  path: string
  depth: number
  label: string
  /** Rendered value; for an object or array its size, as `{3}` or `[3]`. */
  value: string
  kind: "object" | "array" | "string" | "number" | "boolean" | "null"
  expandable: boolean
}

function kindOf(value: unknown): JsonRow["kind"] {
  if (value === null) return "null"
  if (Array.isArray(value)) return "array"
  const type = typeof value
  return type === "string" || type === "number" || type === "boolean" ? type : "object"
}

function holds(value: unknown, needle: string, label: string): boolean {
  if (label.toLowerCase().includes(needle)) return true
  if (value !== null && typeof value === "object") {
    return Object.entries(value).some(([key, child]) => holds(child, needle, key))
  }
  return String(value).toLowerCase().includes(needle)
}

/**
 * A payload as flat rows, skipping what is collapsed. With `filter`, only the
 * fields whose name or value hold it, plus the parents leading to them.
 */
export function jsonRows(root: object, collapsed: ReadonlySet<string>, filter = ""): JsonRow[] {
  const needle = filter.trim().toLowerCase()
  const rows: JsonRow[] = []
  const walk = (value: object, parent: string, depth: number) => {
    for (const [label, child] of Object.entries(value)) {
      if (needle && !holds(child, needle, label)) continue
      const path = parent ? `${parent}.${label}` : label
      const kind = kindOf(child)
      const nested = kind === "object" || kind === "array"
      const size = nested ? Object.keys(child as object).length : 0
      const shown = kind === "array" ? `[${size}]` : kind === "object" ? `{${size}}` : kind === "string" ? (child as string) : String(child)
      rows.push({ path, depth, label, value: shown, kind, expandable: nested && size > 0 })
      if (nested && !collapsed.has(path)) walk(child as object, path, depth + 1)
    }
  }
  walk(root, "", 0)
  return rows
}

const STACK_FRAME = /^\s*(?:at\s+\S|File ".+", line \d+|#\d+\s|\S+\.\w+:\d+)/

/** Text split into lines, with a stack's frames marked; null when it holds no stack. */
export function stackLines(text: string): { text: string; frame: boolean }[] | null {
  const lines = text.split(/\r?\n/).map((line) => ({ text: line, frame: STACK_FRAME.test(line) }))
  return lines.length > 1 && lines.some((line) => line.frame) ? lines : null
}

export type LogExportFormat = "text" | "ndjson"

/** Lines as a file: readable text, or one JSON object per line. */
export function exportLines<L>(lines: readonly L[], format: LogExportFormat, asText: (line: L) => string): string {
  const rows = format === "ndjson" ? lines.map((line) => JSON.stringify(line)) : lines.map(asText)
  return rows.join("\n")
}

/** The inclusive run between two row numbers, whichever order they came in. */
export function rowSpan(from: number, to: number): [number, number] {
  return from <= to ? [from, to] : [to, from]
}

/*
 * Stack traces. A runtime writes one error over many lines (Java's `\tat`
 * frames and `Caused by:`, Node's `    at`, Python's traceback), and a stream
 * that delivers them line by line made one error look like thirty: thirty
 * rows, thirty hits for a search, thirty in the error count. Those lines
 * belong to one entry.
 */
const FRAME = /^\s+at\s+\S/
const JAVA_TAIL = /^\s*(?:\.\.\. \d+ (?:more|common frames omitted)|Caused by: |Suppressed: )/
const EXCEPTION = /^[\w$.]*(?:Exception|Error|Throwable|Panic)\b(?::.*)?$/
const PY_START = /^Traceback \(most recent call last\):\s*$/
/* The sentences Python puts between the tracebacks of a chain. */
const PY_CHAIN = /^(?:The above exception was the direct cause of the following exception:|During handling of the above exception, another exception occurred:)\s*$/
/* The line that ends a Python traceback: the exception's (dotted) class, and its message after a colon. */
const PY_END = /^[A-Za-z_][\w.]*(?::\s.*|:)?$/
/* A line written by the logger that the traceback belongs to: it was about a failure. */
const FAILURE_WORDS = /\b(?:error|exception|fail(?:ed|ure)?|crash(?:ed)?|traceback|unhandled|fatal)\b/i
const CALM_JSON = /"level"\s*:\s*"(?:info|debug|trace)"/i

/** True when a message spans lines and reads as a stack trace. */
export function isTrace(message: string): boolean {
  const lines = message.split(/\r?\n/)
  if (lines.length < 2) return false
  return lines.some((l, i) => PY_START.test(l) || FRAME.test(l) || JAVA_TAIL.test(l) || (i > 0 && EXCEPTION.test(l.trim())))
}

/** Whether a gap row offers to load: not once the app marked it unavailable, nor while it is being read. */
export function gapLoadable(gap: { loading?: boolean; unavailable?: string } | undefined): boolean {
  return !!gap && !gap.loading && !gap.unavailable
}

/**
 * What a folded trace shows while shut, and the rest. A Python traceback that
 * stands alone is summed up by its last line, the exception, which is what a
 * reader wants first; anything else by its first line.
 */
export function traceHead(message: string): { head: string; rest: string; more: number } {
  const lines = message.split(/\r?\n/)
  if (PY_START.test(lines[0]!)) {
    for (let i = lines.length - 1; i > 0; i--) {
      if (PY_END.test(lines[i]!) && !PY_CHAIN.test(lines[i]!)) return { head: lines[i]!, rest: message, more: lines.length }
    }
  }
  return { head: lines[0]!, rest: lines.slice(1).join("\n"), more: lines.length - 1 }
}

/**
 * Folds the lines of each stack trace into one entry.
 *
 * - Java and Node: the frames, `Caused by:` and `... n more`, and the
 *   exception's line just before its frames, join the line before them.
 * - Python: from `Traceback (most recent call last):` to the exception's line
 *   everything belongs to it (frames, the code under them over several lines,
 *   the ^^^ and ~~~ markers, `...<n lines>...`, blank lines), and a chain
 *   sentence ("The above exception was the direct cause…") carries the trace
 *   on into the next traceback. The traceback joins the line before it when
 *   that line was about a failure (the logger's `log.exception` message);
 *   after an unrelated line it is an entry of its own.
 *
 * A line from another source, a gap row or a typed command never joins. Each
 * entry keeps the index of its first line; a folded entry with no level of its
 * own, or one a traceback opens, reads as an error.
 */
export function joinTraces<L extends { message: string; level?: string; source?: string; gap?: unknown; origin?: string }>(lines: readonly L[]): { line: L; n: number }[] {
  const out: { line: L; n: number; parts: string[]; opened: boolean }[] = []
  /* Inside a Python traceback: "body" until its exception line, "chain" right after one, where a chain sentence may follow. */
  let py: "body" | "after" | null = null
  let javaTrace = false
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n]!
    const text = line.message
    const head = out[out.length - 1]
    const joinable =
      !!head && head.line.source === line.source && !head.line.gap && !line.gap && head.line.origin !== "input" && line.origin !== "input"
    let joins = false
    let opens = false

    if (PY_START.test(text)) {
      const before = head?.parts[head.parts.length - 1] ?? ""
      const aboutFailure =
        head?.line.level === "error" || head?.line.level === "fatal" || (FAILURE_WORDS.test(before) && !CALM_JSON.test(before))
      // Carried on by a chain sentence, or the message the logger wrote about it.
      joins = joinable && (py === "after" || (head!.parts.length === 1 && aboutFailure) || (py === null && head!.opened && PY_CHAIN.test(before)))
      opens = !joins
      py = "body"
      javaTrace = false
    } else if (py === "body") {
      joins = joinable
      // The exception's own line ends the traceback; indented lines and blanks are its body.
      if (!/^\s/.test(text) && text.trim() !== "" && PY_END.test(text)) py = "after"
      if (!joinable) py = null
    } else if (py === "after") {
      joins = joinable && (PY_CHAIN.test(text) || text.trim() === "")
      if (!joins) py = null
    } else {
      const frame = FRAME.test(text) || JAVA_TAIL.test(text)
      const nextIsFrame = n + 1 < lines.length && FRAME.test(lines[n + 1]!.message)
      joins = joinable && (frame || (EXCEPTION.test(text.trim()) && (nextIsFrame || javaTrace)))
      javaTrace = joins || (frame && joinable)
    }

    if (joins) {
      head!.parts.push(text)
      head!.opened = true
    } else {
      out.push({ line: opens ? { ...line, level: line.level ?? "error" } : line, n, parts: [text], opened: false })
    }
  }
  return out.map(({ line, n, parts }) => {
    // Blank lines inside a trace carry nothing once it is one entry.
    const kept = parts.filter((p, i) => i === 0 || p.trim() !== "")
    return kept.length === 1 ? { line, n } : { line: { ...line, message: kept.join("\n"), level: line.level ?? "error" }, n }
  })
}
