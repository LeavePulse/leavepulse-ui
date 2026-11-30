/*
 * A line diff: which lines of `before` were removed, which of `after` were
 * added, and which stayed. Longest common subsequence over the lines between
 * the common head and tail (which are skipped first, so a config with a few
 * edits costs little even when long).
 */
export type DiffOp = "same" | "add" | "remove"

export interface DiffLine {
  op: DiffOp
  text: string
  /** Line number in `before` (same, remove). */
  a?: number
  /** Line number in `after` (same, add). */
  b?: number
}

const LIMIT = 4_000_000

/* Lines of a text: CRLF read as LF (or every line differs from a Windows file), and nothing as no lines (a new file is all additions). */
const linesOf = (text: string) => (text === "" ? [] : text.replace(/\r\n?/g, "\n").split("\n"))

export function diffLines(before: string, after: string): DiffLine[] {
  const a = linesOf(before)
  const b = linesOf(after)
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) head++
  let tail = 0
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  const am = a.slice(head, a.length - tail)
  const bm = b.slice(head, b.length - tail)
  const out: DiffLine[] = []
  for (let i = 0; i < head; i++) out.push({ op: "same", text: a[i]!, a: i + 1, b: i + 1 })

  if (am.length * bm.length > LIMIT) {
    // Too big to align line by line: everything in the middle changed.
    am.forEach((text, i) => out.push({ op: "remove", text, a: head + i + 1 }))
    bm.forEach((text, i) => out.push({ op: "add", text, b: head + i + 1 }))
  } else {
    const n = am.length
    const m = bm.length
    const table = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--) table[i]![j] = am[i] === bm[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!)
    let i = 0
    let j = 0
    while (i < n || j < m) {
      if (i < n && j < m && am[i] === bm[j]) {
        out.push({ op: "same", text: am[i]!, a: head + i + 1, b: head + j + 1 })
        i++
        j++
      } else if (j < m && (i >= n || table[i]![j + 1]! >= table[i + 1]![j]!)) {
        out.push({ op: "add", text: bm[j]!, b: head + j + 1 })
        j++
      } else {
        out.push({ op: "remove", text: am[i]!, a: head + i + 1 })
        i++
      }
    }
  }
  for (let k = 0; k < tail; k++) {
    const ai = a.length - tail + k
    const bi = b.length - tail + k
    out.push({ op: "same", text: a[ai]!, a: ai + 1, b: bi + 1 })
  }
  // Removals before additions in a changed run: reads as "this became that".
  for (let k = 1; k < out.length; k++) {
    if (out[k]!.op === "remove" && out[k - 1]!.op === "add") {
      let s = k
      while (s > 0 && out[s - 1]!.op === "add") s--
      const [line] = out.splice(k, 1)
      out.splice(s, 0, line!)
    }
  }
  return out
}

/** Unchanged runs longer than 2 × `context` folded into one gap, keeping `context` lines around each change. */
export type DiffRow = DiffLine | { op: "gap"; count: number; at: number }

export function foldUnchanged(lines: DiffLine[], context = 3): DiffRow[] {
  const out: DiffRow[] = []
  let k = 0
  while (k < lines.length) {
    if (lines[k]!.op !== "same") {
      out.push(lines[k]!)
      k++
      continue
    }
    let end = k
    while (end < lines.length && lines[end]!.op === "same") end++
    const run = end - k
    const keepHead = k === 0 ? 0 : context
    const keepTail = end === lines.length ? 0 : context
    if (run > keepHead + keepTail + 1) {
      out.push(...lines.slice(k, k + keepHead))
      out.push({ op: "gap", count: run - keepHead - keepTail, at: k + keepHead })
      out.push(...lines.slice(end - keepTail, end))
    } else out.push(...lines.slice(k, end))
    k = end
  }
  return out
}
