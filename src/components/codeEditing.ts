/*
 * The pure half of LpCodeBlock's editing aids: where the caret is in lines and
 * columns, the word around it, which completions match what was typed and what
 * accepting one writes, and whether an edit reaches into a locked line. No DOM
 * here; the component measures and this decides.
 */

/** Where the caret stands, handed to `completions` and (with the word) to `hover`. */
export interface CodeCursor {
  /** The whole text. */
  text: string
  /** The caret's offset in `text`. */
  offset: number
  /** 0-based line index. */
  line: number
  /** 0-based column in that line (characters, a tab counts as one). */
  column: number
  /** The line the caret is on, without its line break. */
  lineText: string
  /** `lineText` up to the caret. */
  before: string
}

/** One suggestion in the completion list. */
export interface CodeCompletion {
  label: string
  /** What is written in place of the replaced characters. Defaults to `label`. */
  insert?: string
  /** How many characters before the caret it replaces. Defaults to the word before the caret. */
  replace?: number
  /** "key", "value", "section" or anything else: shown as a small tag. */
  kind?: string
  /** Short, on the right of the row. */
  detail?: string
  /** Longer, shown beside the list while the item is active. */
  documentation?: string
  /** Drawn struck through. */
  deprecated?: boolean
  /** The key's path, for the consumer's own use (segments may hold dots). Carried untouched to `complete`. */
  path?: string[]
}

/** What `hover` is asked about: the caret (or pointer) position and the word under it. */
export type CodeHoverAt = CodeCursor & { word: string }

/** What `hover` answers with. */
export interface CodeHover {
  title?: string
  body: string
  href?: string
  /** The link's text; defaults to the `learnMore` label. */
  hrefLabel?: string
}

/** A run of lines nobody may edit. Line indexes are 0-based and inclusive. */
export interface CodeLockedLines {
  from: number
  to: number
  /** Why: shown when an edit is refused and on the gutter lock. */
  reason: string
  /** A way out, offered beside the reason (e.g. "Edit in settings"). */
  action?: { label: string; onSelect: () => void }
}

/** The `locked-edit` event: the lock an edit ran into. */
export interface CodeLockedEdit {
  range: { from: number; to: number }
  reason: string
}

/** A change to the text: [from, to) replaced by `insert`. */
export interface TextEdit {
  from: number
  to: number
  insert: string
}

const WORD = /[\p{L}\p{N}_$-]/u

/** A character that belongs to a word (letters, digits, `_`, `$`, `-`). */
export function isWordChar(ch: string | undefined): boolean {
  return !!ch && WORD.test(ch)
}

/** The caret at `offset` as line, column and the text around it. */
export function cursorAt(text: string, offset: number): CodeCursor {
  const at = Math.max(0, Math.min(offset, text.length))
  const lineStart = text.lastIndexOf("\n", at - 1) + 1
  const nextBreak = text.indexOf("\n", at)
  const lineText = text.slice(lineStart, nextBreak < 0 ? text.length : nextBreak)
  let line = 0
  for (let i = text.indexOf("\n"); i >= 0 && i < lineStart; i = text.indexOf("\n", i + 1)) line++
  const column = at - lineStart
  return { text, offset: at, line, column, lineText, before: lineText.slice(0, column) }
}

/** Offset of the start of 0-based `line` (the end of the text past the last one). */
export function lineStart(text: string, line: number): number {
  let at = 0
  for (let i = 0; i < line; i++) {
    const next = text.indexOf("\n", at)
    if (next < 0) return text.length
    at = next + 1
  }
  return at
}

/** How many word characters stand right before `column` in `lineText`. */
export function wordBefore(lineText: string, column: number): number {
  let n = 0
  while (column - n > 0 && isWordChar(lineText[column - n - 1])) n++
  return n
}

/** The word touching `offset` (around it, or ending at it), or null between words. */
export function wordAt(text: string, offset: number): { from: number; to: number; word: string } | null {
  let from = offset
  let to = offset
  while (from > 0 && isWordChar(text[from - 1])) from--
  while (to < text.length && isWordChar(text[to])) to++
  return from === to ? null : { from, to, word: text.slice(from, to) }
}

/** What accepting `item` at `cursor` writes. */
export function completionEdit(cursor: CodeCursor, item: CodeCompletion): TextEdit {
  const replace = Math.max(0, Math.min(item.replace ?? wordBefore(cursor.lineText, cursor.column), cursor.offset))
  return { from: cursor.offset - replace, to: cursor.offset, insert: item.insert ?? item.label }
}

/**
 * The items that match what was typed: those whose label (or insert) starts
 * with the text they would replace come first, then those that merely contain
 * it, each group in the order given. Case is ignored. Nothing typed keeps all.
 */
export function filterCompletions(items: readonly CodeCompletion[], cursor: CodeCursor): CodeCompletion[] {
  const starts: CodeCompletion[] = []
  const contains: CodeCompletion[] = []
  for (const item of items) {
    const edit = completionEdit(cursor, item)
    const typed = cursor.text.slice(edit.from, edit.to).toLowerCase()
    if (!typed) {
      starts.push(item)
      continue
    }
    const label = item.label.toLowerCase()
    const insert = (item.insert ?? item.label).toLowerCase()
    // Already written out in full: offering it again would only be in the way.
    if (insert === typed && label === typed) continue
    if (label.startsWith(typed) || insert.startsWith(typed)) starts.push(item)
    else if (label.includes(typed)) contains.push(item)
  }
  return [...starts, ...contains]
}

/** The on-screen column of `column` in `lineText`, tabs expanded to `tabSize` stops. */
export function visualColumn(lineText: string, column: number, tabSize = 8): number {
  let v = 0
  for (let i = 0; i < column && i < lineText.length; i++) v = lineText[i] === "\t" ? (Math.floor(v / tabSize) + 1) * tabSize : v + 1
  return v + Math.max(0, column - lineText.length)
}

/** The character column nearest to on-screen column `visual` (the inverse of visualColumn). */
export function columnAtVisual(lineText: string, visual: number, tabSize = 8): number {
  let v = 0
  for (let i = 0; i < lineText.length; i++) {
    const next = lineText[i] === "\t" ? (Math.floor(v / tabSize) + 1) * tabSize : v + 1
    if (visual < (v + next) / 2) return i
    v = next
  }
  return lineText.length
}

/** A locked run as offsets: [start, end) covers its lines' text, line breaks between them included. */
export interface LockSpan {
  lock: CodeLockedLines
  start: number
  end: number
}

/** Each lock as the offsets it covers in `text`; locks past the last line are dropped. */
export function lockSpans(text: string, locks: readonly CodeLockedLines[] | undefined): LockSpan[] {
  if (!locks?.length) return []
  const starts = [0]
  for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) starts.push(i + 1)
  const out: LockSpan[] = []
  for (const lock of locks) {
    const from = Math.max(0, Math.floor(lock.from))
    const to = Math.min(starts.length - 1, Math.floor(lock.to))
    if (from > to) continue
    const start = starts[from]!
    const end = to + 1 < starts.length ? starts[to + 1]! - 1 : text.length
    out.push({ lock, start, end })
  }
  return out
}

/** Each locked line index to its lock (the first one, where they overlap). */
export function lockedLineMap(locks: readonly CodeLockedLines[] | undefined): Map<number, CodeLockedLines> {
  const map = new Map<number, CodeLockedLines>()
  for (const lock of locks ?? []) for (let i = Math.max(0, lock.from); i <= lock.to; i++) if (!map.has(i)) map.set(i, lock)
  return map
}

/*
 * Whether `edit` would change a locked line, and which. A locked line's text
 * and the line breaks around it are untouchable: removing either would join it
 * to a neighbour. Inserting right at a locked run's edge is fine only when the
 * insert keeps the run whole: ending in a line break at its start (a new line
 * above it), starting with one at its end (a new line below it).
 */
export function refusedBy(text: string, spans: readonly LockSpan[], edit: TextEdit): LockSpan | null {
  for (const span of spans) {
    const guardStart = span.start > 0 ? span.start - 1 : 0
    const guardEnd = span.end < text.length ? span.end + 1 : span.end
    if (edit.from < edit.to) {
      if (edit.from < guardEnd && edit.to > guardStart) return span
      continue
    }
    if (!edit.insert) continue
    const at = edit.from
    if (at > span.start && at < span.end) return span
    const aboveOk = edit.insert.endsWith("\n")
    const belowOk = edit.insert.startsWith("\n")
    if (at === span.start && at === span.end) {
      if (!aboveOk && !belowOk) return span
    } else if (at === span.start) {
      if (!aboveOk) return span
    } else if (at === span.end) {
      if (!belowOk) return span
    }
  }
  return null
}

/**
 * The one edit that turns `before` into `after`. With `caret` (where the
 * caret stands in `after`) a change that could have been made in more than
 * one place is read as ending at the caret, where it was typed.
 */
export function diffEdit(before: string, after: string, caret?: number): TextEdit {
  let suffix = 0
  const maxSuffix = Math.min(before.length, after.length, caret === undefined ? Infinity : after.length - caret)
  while (suffix < maxSuffix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++
  let prefix = 0
  const maxPrefix = Math.min(before.length - suffix, after.length - suffix)
  while (prefix < maxPrefix && before[prefix] === after[prefix]) prefix++
  return { from: prefix, to: before.length - suffix, insert: after.slice(prefix, after.length - suffix) }
}

/** `text` with `edit` applied. */
export function applyEdit(text: string, edit: TextEdit): string {
  return text.slice(0, edit.from) + edit.insert + text.slice(edit.to)
}

/*
 * What a `beforeinput` would change, from the selection and the input type,
 * or null when it cannot be told in advance (the input handler then checks
 * the result instead). Word and line deletions are measured the way the
 * browser does on a plain textarea, near enough for a lock check.
 */
export function editFromInput(text: string, start: number, end: number, inputType: string, data: string | null): TextEdit | null {
  if (inputType.startsWith("insert")) {
    if (inputType === "insertFromDrop") return null
    const insert = inputType === "insertLineBreak" || inputType === "insertParagraph" ? "\n" : (data ?? "")
    return { from: start, to: end, insert }
  }
  if (!inputType.startsWith("delete")) return null
  if (start !== end) return { from: start, to: end, insert: "" }
  const lineFrom = text.lastIndexOf("\n", start - 1) + 1
  const nextBreak = text.indexOf("\n", start)
  const lineTo = nextBreak < 0 ? text.length : nextBreak
  switch (inputType) {
    case "deleteContentBackward":
      return start > 0 ? { from: start - (isLowSurrogate(text, start - 1) ? 2 : 1), to: start, insert: "" } : null
    case "deleteContentForward":
      return start < text.length ? { from: start, to: start + (isHighSurrogate(text, start) ? 2 : 1), insert: "" } : null
    case "deleteWordBackward": {
      const m = /(?:[\p{L}\p{N}_$]+|[^\p{L}\p{N}_$\s]+)?\s*$/u.exec(text.slice(0, start))
      const len = Math.max(1, m?.[0].length ?? 1)
      return start > 0 ? { from: start - len, to: start, insert: "" } : null
    }
    case "deleteWordForward": {
      const m = /^\s*(?:[\p{L}\p{N}_$]+|[^\p{L}\p{N}_$\s]+)?/u.exec(text.slice(start))
      const len = Math.max(1, m?.[0].length ?? 1)
      return start < text.length ? { from: start, to: start + len, insert: "" } : null
    }
    case "deleteSoftLineBackward":
    case "deleteHardLineBackward":
      return { from: lineFrom === start && start > 0 ? start - 1 : lineFrom, to: start, insert: "" }
    case "deleteSoftLineForward":
    case "deleteHardLineForward":
      return { from: start, to: lineTo === start && start < text.length ? start + 1 : lineTo, insert: "" }
    default:
      return null
  }
}

function isLowSurrogate(text: string, i: number) {
  const c = text.charCodeAt(i)
  return c >= 0xdc00 && c <= 0xdfff && i > 0
}
function isHighSurrogate(text: string, i: number) {
  const c = text.charCodeAt(i)
  return c >= 0xd800 && c <= 0xdbff && i + 1 < text.length
}
