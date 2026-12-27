import { describe, expect, test } from "bun:test"
import { lyricRows, nextChange, rowsAt, wordShare } from "../src/composables/lyrics"
import { mainColors } from "../src/composables/coverColors"
import { parseLyrics } from "../src/composables/lyricText"

describe("parseLyrics", () => {
  test("LRC lines, sorted, with an offset and tags left out", () => {
    const lines = parseLyrics("[ar:Nobody]\n[offset:500]\n[00:10.50]Second\n[00:02.5]First")
    expect(lines).toEqual([{ start: 2, text: "First" }, { start: 10, text: "Second" }])
  })
  test("plain text has no times and keeps its blank lines inside", () => {
    expect(parseLyrics("\nOne\n\nTwo\n")).toEqual([{ text: "One" }, { text: "" }, { text: "Two" }])
  })
  test("a line under several times is several lines, its words moved along", () => {
    const [a, b] = parseLyrics("[00:10.00][00:20.00]<00:10.00>Go <00:10.50>on<00:11.00>")
    expect(a!.words!.map((w) => w.start)).toEqual([10, 10.5])
    expect(b!.words!.map((w) => [w.start, w.end])).toEqual([[20, 20.5], [20.5, 21]])
  })
  test("words and syllables", () => {
    const [line] = parseLyrics("[00:01.00]<00:01.00>Ev<00:01.50>ery <00:02.00>word<00:03.00>")
    expect(line!.text).toBe("Every word")
    expect(line!.end).toBe(3)
    expect(line!.words).toEqual([
      { text: "Every", start: 1, end: 2, syllables: [{ text: "Ev", start: 1, end: 1.5 }, { text: "ery", start: 1.5, end: 2 }] },
      { text: "word", start: 2, end: 3 },
    ])
  })
  test("square brackets inside a line are word times too", () => {
    expect(parseLyrics("[00:01.00]One [00:02.00]two")[0]!.words!.map((w) => [w.text, w.start])).toEqual([["One", 1], ["two", 2]])
  })
  test("voices and a backing line", () => {
    const [line, other] = parseLyrics("[00:01.00]v1: Hello\n[bg: <00:01.40>oh <00:01.80>yes<00:02.20>]\n[00:01.00]v2: Goodbye")
    expect(line).toMatchObject({ voice: "v1", text: "Hello", backing: [{ text: "oh yes", start: 1.4, end: 2.2 }] })
    expect(other).toMatchObject({ voice: "v2", text: "Goodbye" })
    expect(other!.backing).toBeUndefined()
  })
  test("Japanese pieces are words of their own; closing marks stay with the one before", () => {
    const [line] = parseLyrics("[00:01.00]<00:01.00>海<00:01.50>を<00:02.00>見る<00:02.50>。<00:03.00>")
    expect(line!.words!.map((w) => w.text)).toEqual(["海", "を", "見る。"])
    expect(line!.words![0]!.joined).toBe(true)
  })
  test("nonsense neither throws nor becomes markup", () => {
    const [line] = parseLyrics("[00:05.00]<00:09.00><b>Loud</b> <00:01.00>back<99:99.99>")
    expect(line!.text).toBe("<b>Loud</b> back")
    expect(line!.words!.every((w, i, all) => w.end >= w.start && (!i || w.start >= all[i - 1]!.start))).toBe(true)
    for (const text of ["[", "[::]", "[bg:", "[bg: lost]", "[00:01.00]v1:", "<00:01.00>"]) expect(() => parseLyrics(text)).not.toThrow()
  })
})

describe("time", () => {
  test("two voices are lit together, each until it is over", () => {
    const rows = lyricRows([{ start: 1, end: 5, text: "A", voice: "a" }, { start: 3, end: 8, text: "B", voice: "b" }])
    expect(rowsAt(rows, 2)).toEqual([0])
    expect(rowsAt(rows, 4)).toEqual([0, 1])
    expect(rowsAt(rows, 6)).toEqual([1])
    expect(rowsAt(rows, 9)).toEqual([])
    expect(nextChange(rows, 4)).toBe(5)
    expect(nextChange(rows, 9)).toBeUndefined()
  })
  test("the next line lights early, and a line being sung is not cut short for it", () => {
    const rows = lyricRows(parseLyrics("[00:01.00]<00:01.00>One<00:03.00>\n[00:03.00]Two"))
    expect(rowsAt(rows, 2.9, 0.2)).toEqual([0, 1])
    expect(rowsAt(rows, 3, 0.2)).toEqual([1])
    expect(nextChange(rows, 2.9, 0.2)).toBe(3)
  })
  test("a long pause is a row of its own, a short one keeps the line lit", () => {
    const rows = lyricRows(parseLyrics("[00:06.00]A\n[00:10.00]\n[00:12.00]B\n[00:15.00]\n[00:25.00]C"))
    expect(rows.map((r) => [r.line?.text, r.from, r.to])).toEqual([[undefined, 0, 6], ["A", 6, 12], ["B", 12, 15], [undefined, 15, 25], ["C", 25, Infinity]])
  })
  test("a backing line may start before its line and end after it", () => {
    const [, row] = lyricRows([{ start: 5, end: 7, text: "A", backing: [{ text: "ah", start: 4.5, end: 9 }] }])
    expect([row!.from, row!.to]).toEqual([4.5, 9])
  })
  test("a word fills by its syllables and waits between them", () => {
    const word = { text: "aabb", start: 1, end: 4, syllables: [{ text: "aa", start: 1, end: 2 }, { text: "bb", start: 3, end: 4 }] }
    expect([0, 1.5, 2.5, 3.5, 5].map((t) => wordShare(word, t))).toEqual([0, 0.25, 0.5, 0.75, 1])
    expect(wordShare(word, 2.5, [0.7, 0.3])).toBe(0.7)
  })
})

describe("mainColors", () => {
  const paint = (...parts: [number, number[]][]) => parts.flatMap(([n, rgb]) => Array.from({ length: n }, () => [...rgb, 255]).flat())
  test("the most present first, colour before grey, and three that differ", () => {
    const colors = mainColors(paint([120, [20, 90, 110]], [60, [220, 160, 60]], [40, [200, 60, 60]], [36, [128, 128, 128]]))
    expect(colors).toEqual(["rgb(20 90 110)", "rgb(220 160 60)", "rgb(200 60 60)"])
  })
  test("one colour gives its shades, nothing gives nothing", () => {
    expect(new Set(mainColors(paint([256, [40, 80, 40]]))).size).toBe(3)
    expect(mainColors([0, 0, 0, 0])).toBeNull()
  })
})
