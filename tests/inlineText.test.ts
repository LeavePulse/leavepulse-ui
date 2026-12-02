import { describe, expect, test } from "bun:test"
import { inlineDoc, inlineFiles, inlinePieces, inlineText, inlineTextWithoutFiles } from "../src/editor/inlineText"
import { attachmentKey } from "../src/composables/useAttachments"

const file = (name: string, size = 1) => new File(["x".repeat(size)], name, { type: "image/png", lastModified: 1 })

describe("inlinePieces", () => {
  test("a marker of a file in files becomes that file, between the words", () => {
    const shot = file("shot.png")
    expect(inlinePieces("see [shot.png] here", [shot])).toEqual([[{ text: "see " }, { file: shot }, { text: " here" }]])
  })

  test("a marker no file answers stays text", () => {
    expect(inlinePieces("an [aside] here", [])).toEqual([[{ text: "an [aside] here" }]])
  })

  test("each file is taken once, in the order the markers come", () => {
    const a = file("a.png", 1)
    const b = file("a.png", 2)
    const lines = inlinePieces("[a.png] [a.png] [a.png]", [a, b])
    expect(lines).toEqual([[{ file: a }, { text: " " }, { file: b }, { text: " [a.png]" }]])
  })

  test("lines are kept, an empty one included", () => {
    const a = file("a.png")
    expect(inlinePieces("one\n\n[a.png]", [a])).toEqual([[{ text: "one" }], [], [{ file: a }]])
  })

  test("files no marker names go to the end of the text", () => {
    const a = file("a.png")
    const b = file("b.png")
    expect(inlinePieces("hi [b.png]\nbye", [a, b])).toEqual([[{ text: "hi " }, { file: b }], [{ text: "bye" }, { file: a }]])
  })
})

describe("inlineFiles", () => {
  test("the files in text order, the unnamed ones after", () => {
    const a = file("a.png")
    const b = file("b.png")
    const c = file("c.png")
    expect(inlineFiles("[c.png] then [a.png]", [a, b, c])).toEqual([c, a, b])
  })
})

describe("inlineText", () => {
  test("round-trips a text whose markers all name files", () => {
    const a = file("a.png")
    const text = "before [a.png] after\nsecond line"
    expect(inlineText(inlinePieces(text, [a]))).toBe(text)
  })

  test("an unnamed file is written at the end", () => {
    const a = file("a.png")
    expect(inlineText(inlinePieces("hello", [a]))).toBe("hello[a.png]")
  })
})

describe("inlineTextWithoutFiles", () => {
  test("drops the files' markers and keeps any other bracket", () => {
    const a = file("a.png")
    expect(inlineTextWithoutFiles("see [a.png] and [note]", [a])).toBe("see  and [note]")
  })
})

describe("inlineDoc", () => {
  test("paragraphs of text and attachment nodes keyed by the file", () => {
    const a = file("a.png")
    expect(inlineDoc("x [a.png]\n", [a])).toEqual({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "x " }, { type: "attachment", attrs: { id: attachmentKey(a) } }] },
        { type: "paragraph" },
      ],
    })
  })
})
