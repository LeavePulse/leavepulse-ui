import { describe, expect, test } from "bun:test"
import {
  applyEdit,
  columnAtVisual,
  completionEdit,
  cursorAt,
  diffEdit,
  editFromInput,
  filterCompletions,
  lineStart,
  lockedLineMap,
  lockSpans,
  refusedBy,
  visualColumn,
  wordAt,
  wordBefore,
  type CodeCompletion,
  type TextEdit,
} from "../src/components/codeEditing"

const TEXT = "server:\n  port: 25565\n  motd: hi\nlevel: world"

describe("cursorAt", () => {
  test("reads line, column and the text before the caret", () => {
    const at = cursorAt(TEXT, TEXT.indexOf("port") + 2)
    expect(at.line).toBe(1)
    expect(at.column).toBe(4)
    expect(at.lineText).toBe("  port: 25565")
    expect(at.before).toBe("  po")
  })
  test("handles the very start and end", () => {
    expect(cursorAt(TEXT, 0)).toMatchObject({ line: 0, column: 0, before: "" })
    expect(cursorAt(TEXT, TEXT.length)).toMatchObject({ line: 3, column: 12, lineText: "level: world" })
    expect(cursorAt("a\n", 2)).toMatchObject({ line: 1, column: 0, lineText: "" })
  })
  test("lineStart is its inverse", () => {
    expect(lineStart(TEXT, 1)).toBe(TEXT.indexOf("  port"))
    expect(lineStart(TEXT, 9)).toBe(TEXT.length)
  })
})

describe("words", () => {
  test("wordBefore counts word characters, dashes included", () => {
    expect(wordBefore("  online-mo", 11)).toBe(9)
    expect(wordBefore("key: ", 5)).toBe(0)
  })
  test("wordAt finds the word around or ending at an offset", () => {
    expect(wordAt("a server-port=1", 5)).toEqual({ from: 2, to: 13, word: "server-port" })
    expect(wordAt("abc def", 3)?.word).toBe("abc")
    expect(wordAt("a  b", 2)).toBeNull()
  })
})

describe("completions", () => {
  const items: CodeCompletion[] = [
    { label: "port" },
    { label: "motd" },
    { label: "report" },
    { label: "pvp", insert: "pvp: true" },
  ]
  test("prefix matches come before substring matches", () => {
    const text = "  po"
    expect(filterCompletions(items, cursorAt(text, 4)).map((i) => i.label)).toEqual(["port", "report"])
  })
  test("nothing typed keeps every item", () => {
    expect(filterCompletions(items, cursorAt("x: ", 3))).toHaveLength(4)
  })
  test("a word already written out in full is not offered again", () => {
    expect(filterCompletions([{ label: "port" }], cursorAt("port", 4))).toEqual([])
  })
  test("the edit replaces the word before the caret by default, or `replace` characters", () => {
    const at = cursorAt("a: pv", 5)
    expect(completionEdit(at, items[3]!)).toEqual({ from: 3, to: 5, insert: "pvp: true" })
    expect(completionEdit(at, { label: "x", replace: 5 })).toEqual({ from: 0, to: 5, insert: "x" })
    expect(completionEdit(at, { label: "x", replace: 99 })).toEqual({ from: 0, to: 5, insert: "x" })
    expect(completionEdit(at, { label: "x", replace: 0 })).toEqual({ from: 5, to: 5, insert: "x" })
  })
  test("an explicit replace range filters by what it covers", () => {
    const at = cursorAt("a.b", 3)
    expect(filterCompletions([{ label: "a.bc", replace: 3 }, { label: "zz", replace: 3 }], at).map((i) => i.label)).toEqual(["a.bc"])
  })
})

describe("columns", () => {
  test("tabs expand to the next stop and back", () => {
    expect(visualColumn("\tab", 1, 4)).toBe(4)
    expect(visualColumn("a\tb", 2, 4)).toBe(4)
    expect(columnAtVisual("\tab", 4, 4)).toBe(1)
    expect(columnAtVisual("\tab", 1, 4)).toBe(0)
    expect(columnAtVisual("abc", 10)).toBe(3)
  })
})

describe("locked lines", () => {
  const text = "a: 1\nlocked: 2\nkeep: 3\nb: 4"
  const spans = lockSpans(text, [{ from: 1, to: 2, reason: "managed" }])
  const start = text.indexOf("locked")
  const end = text.indexOf("\nb")
  const check = (edit: TextEdit) => refusedBy(text, spans, edit)?.lock.reason ?? null

  test("spans cover the locked lines' text", () => {
    expect(spans[0]).toMatchObject({ start, end })
    expect(lockSpans(text, [{ from: 7, to: 9, reason: "x" }])).toEqual([])
    expect(lockSpans(text, [{ from: 3, to: 9, reason: "x" }])[0]).toMatchObject({ start: text.indexOf("b: 4"), end: text.length })
  })
  test("typing inside a locked line is refused", () => {
    expect(check({ from: start + 2, to: start + 2, insert: "x" })).toBe("managed")
    expect(check({ from: start, to: start, insert: "x" })).toBe("managed")
    expect(check({ from: end, to: end, insert: "x" })).toBe("managed")
  })
  test("a new line above or below the run is fine", () => {
    expect(check({ from: start, to: start, insert: "new\n" })).toBeNull()
    expect(check({ from: end, to: end, insert: "\n" })).toBeNull()
    expect(check({ from: end + 1, to: end + 1, insert: "x" })).toBeNull()
  })
  test("deleting into the run, or the line breaks around it, is refused", () => {
    expect(check({ from: start - 1, to: start, insert: "" })).toBe("managed")
    expect(check({ from: end, to: end + 1, insert: "" })).toBe("managed")
    expect(check({ from: 0, to: text.length, insert: "" })).toBe("managed")
    expect(check({ from: 0, to: start - 1, insert: "" })).toBeNull()
    expect(check({ from: end + 1, to: text.length, insert: "z" })).toBeNull()
  })
  test("an empty locked line takes a new line on either side only", () => {
    const t = "a\n\nb"
    const s = lockSpans(t, [{ from: 1, to: 1, reason: "r" }])
    expect(refusedBy(t, s, { from: 2, to: 2, insert: "x" })).not.toBeNull()
    expect(refusedBy(t, s, { from: 2, to: 2, insert: "\nx" })).toBeNull()
    expect(refusedBy(t, s, { from: 2, to: 2, insert: "x\n" })).toBeNull()
  })
  test("lockedLineMap lists each line once", () => {
    const map = lockedLineMap([{ from: 1, to: 2, reason: "a" }, { from: 2, to: 3, reason: "b" }])
    expect([...map.keys()]).toEqual([1, 2, 3])
    expect(map.get(2)?.reason).toBe("a")
  })
})

describe("diffEdit", () => {
  test("finds the one change", () => {
    expect(diffEdit("abc", "abXc")).toEqual({ from: 2, to: 2, insert: "X" })
    expect(diffEdit("abc", "ac")).toEqual({ from: 1, to: 2, insert: "" })
    const none = diffEdit("same", "same")
    expect(none.insert).toBe("")
    expect(none.from).toBe(none.to)
  })
  test("reads an ambiguous change as ending at the caret", () => {
    // Backspace at the start of the empty last line: the break before the caret went.
    expect(diffEdit("a\n\n", "a\n", 1)).toEqual({ from: 1, to: 2, insert: "" })
    expect(diffEdit("aa", "aaa", 1)).toEqual({ from: 0, to: 0, insert: "a" })
  })
  test("applyEdit undoes the diff", () => {
    const before = "one two three"
    const after = "one 2 three!"
    expect(applyEdit(before, diffEdit(before, after))).toBe(after)
  })
})

describe("editFromInput", () => {
  const text = "ab cd\nef"
  test("typing and line breaks replace the selection", () => {
    expect(editFromInput(text, 1, 1, "insertText", "x")).toEqual({ from: 1, to: 1, insert: "x" })
    expect(editFromInput(text, 1, 3, "insertLineBreak", null)).toEqual({ from: 1, to: 3, insert: "\n" })
    expect(editFromInput(text, 0, 2, "deleteByCut", null)).toEqual({ from: 0, to: 2, insert: "" })
    expect(editFromInput(text, 0, 0, "insertFromDrop", "x")).toBeNull()
  })
  test("deletions reach as far as the browser's", () => {
    expect(editFromInput(text, 6, 6, "deleteContentBackward", null)).toEqual({ from: 5, to: 6, insert: "" })
    expect(editFromInput(text, 5, 5, "deleteContentForward", null)).toEqual({ from: 5, to: 6, insert: "" })
    expect(editFromInput(text, 5, 5, "deleteWordBackward", null)).toEqual({ from: 3, to: 5, insert: "" })
    expect(editFromInput(text, 0, 0, "deleteWordForward", null)).toEqual({ from: 0, to: 2, insert: "" })
    expect(editFromInput(text, 8, 8, "deleteSoftLineBackward", null)).toEqual({ from: 6, to: 8, insert: "" })
    expect(editFromInput(text, 0, 0, "deleteContentBackward", null)).toBeNull()
  })
})
