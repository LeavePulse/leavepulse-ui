import { describe, expect, test } from "bun:test"
import { diffLines, foldUnchanged } from "../src/components/diff"

describe("diffLines", () => {
  test("marks changed lines as a removal then an addition, keeping line numbers", () => {
    const d = diffLines("a\nb\nc", "a\nB\nc\nd")
    expect(d.map((l) => `${l.op}:${l.text}`)).toEqual(["same:a", "remove:b", "add:B", "same:c", "add:d"])
    expect(d.find((l) => l.text === "B")!.b).toBe(2)
    expect(d.find((l) => l.text === "b")!.a).toBe(2)
  })
  test("identical text has no changes", () => {
    expect(diffLines("x\ny", "x\ny").every((l) => l.op === "same")).toBe(true)
  })
})

describe("foldUnchanged", () => {
  test("folds a long unchanged run between changes, keeping context", () => {
    const before = Array.from({ length: 20 }, (_, i) => `l${i}`).join("\n")
    const after = before.replace("l1\n", "L1\n").replace("l18", "L18")
    const rows = foldUnchanged(diffLines(before, after), 2)
    const gap = rows.find((r) => r.op === "gap") as { count: number }
    // l2…l17 is 16 unchanged lines; two of context stay on each side.
    expect(gap.count).toBe(12)
  })
})

describe("diffLines edges", () => {
  test("a new file is all additions, and CRLF matches LF", () => {
    expect(diffLines("", "a\nb").map((l) => l.op)).toEqual(["add", "add"])
    expect(diffLines("a\r\nb", "a\nb").every((l) => l.op === "same")).toBe(true)
  })
})
