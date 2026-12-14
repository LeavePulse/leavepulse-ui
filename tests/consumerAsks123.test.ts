import { describe, expect, test } from "bun:test"
import { getSchema, type JSONContent } from "@tiptap/core"
import { Node } from "@tiptap/pm/model"
import { prosemirrorJSONToYDoc } from "@tiptap/y-tiptap"
import * as Y from "yjs"
import { matchesFilter, type FileNode } from "../src/components/fileTree"
import { optionMatches } from "../src/components/options"
import { HEADING_LEVELS, headingLevelFor, imagePlugin, textPlugin } from "../src/editor/basics"
import { resolvePlugins } from "../src/editor/blocks"
import { documentJSON } from "../src/editor/render"

describe("optionMatches", () => {
  const german = { value: "de", label: "Deutsch", description: "German", keywords: ["Nimetska", "allemand"] }

  test("finds by label, description or keywords, any case, any word order", () => {
    expect(optionMatches(german, "deut")).toBe(true)
    expect(optionMatches(german, "GERMAN")).toBe(true)
    expect(optionMatches(german, "allemand")).toBe(true)
    expect(optionMatches(german, "german deutsch")).toBe(true)
    expect(optionMatches(german, "french")).toBe(false)
  })

  test("e finds ё and é, an empty query matches all, a missing label falls back to the value", () => {
    expect(optionMatches({ value: 1, label: "Зелёний" }, "зеле")).toBe(true)
    expect(optionMatches({ value: 1, label: "Café" }, "cafe")).toBe(true)
    expect(optionMatches({ value: 1, label: "x" }, "  ")).toBe(true)
    expect(optionMatches({ value: "ada@example.com" }, "ada")).toBe(true)
  })

  test("keywords are searched like the label without being the label", () => {
    expect(optionMatches({ value: 1, label: "Moderator", keywords: ["mod", "staff"] }, "staff mod")).toBe(true)
    expect(optionMatches({ value: 1, label: "Moderator" }, "staff")).toBe(false)
  })
})

describe("file tree search", () => {
  const node: FileNode = { id: "rules", name: "Правила чату", kind: "file", keywords: ["FAQ", "Зведення"] }

  test("matches keywords and folds case and accents", () => {
    expect(matchesFilter(node, "docs/Правила чату", { query: "faq" })).toBe(true)
    expect(matchesFilter(node, "docs/Правила чату", { query: "ПРАВИЛА" })).toBe(true)
    expect(matchesFilter(node, "docs/Правила чату", { query: "docs/" })).toBe(true)
    expect(matchesFilter(node, "docs/Правила чату", { query: "ban" })).toBe(false)
  })
})

describe("heading levels", () => {
  test("headingLevelFor keeps an allowed level and takes another to the deepest allowed above it", () => {
    expect(HEADING_LEVELS).toEqual([1, 2, 3, 4, 5, 6])
    expect(headingLevelFor(4)).toBe(4)
    expect(headingLevelFor(4, [1, 2, 3])).toBe(3)
    expect(headingLevelFor(6, [1, 2, 3])).toBe(3)
    expect(headingLevelFor(2, [1, 3])).toBe(1)
    expect(headingLevelFor(1, [2, 3])).toBe(2)
    expect(headingLevelFor(9, [1, 2, 3])).toBe(3)
    expect(headingLevelFor(Number.NaN, [1, 2, 3])).toBe(1)
  })

  const schemaOf = (levels?: (1 | 2 | 3 | 4 | 5 | 6)[]) =>
    getSchema(resolvePlugins([textPlugin({ headingLevels: levels })], { collaborative: false, placeholder: () => "" }).extensions)

  test("every h1-h6 is read, a level outside the list as the nearest allowed one", () => {
    const rules = (levels?: (1 | 2 | 3 | 4 | 5 | 6)[]) =>
      (schemaOf(levels).nodes.heading!.spec.parseDOM ?? []).map((rule) => [rule.tag, (rule.attrs as { level: number }).level])
    expect(rules()).toEqual([["h1", 1], ["h2", 2], ["h3", 3], ["h4", 4], ["h5", 5], ["h6", 6]])
    expect(rules([1, 2, 3])).toEqual([["h1", 1], ["h2", 2], ["h3", 3], ["h4", 3], ["h5", 3], ["h6", 3]])
  })

  test("a stored level outside the list is drawn as the nearest allowed one, not as an h1, and stays stored", () => {
    const schema = schemaOf([1, 2, 3])
    const heading = Node.fromJSON(schema, { type: "heading", attrs: { level: 5 }, content: [{ type: "text", text: "Deep" }] })
    const dom = schema.nodes.heading!.spec.toDOM!(heading) as unknown as [string]
    expect(dom[0]).toBe("h3")
    expect(heading.attrs.level).toBe(5)
  })

  test("the menus offer one block per allowed level", () => {
    const ids = (levels?: (1 | 2 | 3 | 4 | 5 | 6)[]) =>
      resolvePlugins([textPlugin({ headingLevels: levels })], { collaborative: false, placeholder: () => "" })
        .blocks.map((block) => block.id)
        .filter((id) => id.startsWith("heading"))
    expect(ids()).toEqual(["heading1", "heading2", "heading3", "heading4", "heading5", "heading6"])
    expect(ids([1, 2, 3])).toEqual(["heading1", "heading2", "heading3"])
    expect(ids([])).toHaveLength(6)
  })
})

describe("placed image as HTML", () => {
  const schema = getSchema(
    resolvePlugins([textPlugin(), imagePlugin({ upload: async () => "" })], { collaborative: false, placeholder: () => "" }).extensions,
  )
  const draw = (attrs: Record<string, unknown>) =>
    schema.nodes.image!.spec.toDOM!(Node.fromJSON(schema, { type: "image", attrs: { src: "/a.png", alt: "Scheme", ...attrs } })) as unknown as [
      string,
      Record<string, string>,
      [string, Record<string, string>],
      ...[string, Record<string, string>, string][],
    ]

  test("without a width it keeps its own size, capped at the column", () => {
    const [tag, figure, img, ...rest] = draw({})
    expect(tag).toBe("figure")
    expect(figure.style).toContain("width:fit-content")
    expect(figure.style).toContain("max-width:100%")
    expect(figure["data-width"]).toBeUndefined()
    expect(img[0]).toBe("img")
    expect(img[1].src).toBe("/a.png")
    expect(img[1].style).toContain("max-width:100%")
    expect(rest).toHaveLength(0)
  })

  test("a width, a placement and a caption travel on the figure", () => {
    const [, figure, img, caption] = draw({ width: 40, align: "wrapRight", caption: "Where the gate is" })
    expect(figure["data-width"]).toBe("40")
    expect(figure["data-align"]).toBe("wrapRight")
    expect(figure.style).toContain("float:right")
    expect(figure.style).not.toContain("margin:")
    expect(figure.style).toContain("width:40%")
    expect(img[1].style).toContain("width:100%")
    expect(img[1]["data-width"]).toBeUndefined()
    expect(caption![0]).toBe("figcaption")
    expect(caption![2]).toBe("Where the gate is")
  })

  test("a figure is read whole before the bare img rule", () => {
    const rules = schema.nodes.image!.spec.parseDOM ?? []
    expect(rules[0]!.tag).toBe("figure[data-lp-image]")
    expect(rules.some((rule) => rule.tag?.startsWith("img[src]"))).toBe(true)
  })
})

describe("documentJSON", () => {
  const schema = getSchema(resolvePlugins([textPlugin()], { collaborative: false, placeholder: () => "" }).extensions)
  const json: JSONContent = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 4, textAlign: null }, content: [{ type: "text", text: "Четвертий рівень" }] },
      { type: "paragraph", attrs: { textAlign: null }, content: [{ type: "text", text: "Bold", marks: [{ type: "bold" }] }] },
    ],
  }

  test("reads a Yjs update and a Yjs document in the editor's field", () => {
    const doc = prosemirrorJSONToYDoc(schema, json, "default")
    const fromBytes = documentJSON(Y.encodeStateAsUpdate(doc))
    expect(fromBytes.content?.[0]).toMatchObject({ type: "heading", attrs: { level: 4 }, content: [{ text: "Четвертий рівень" }] })
    expect(fromBytes.content?.[1]?.content?.[0]).toMatchObject({ text: "Bold", marks: [{ type: "bold" }] })
    expect(documentJSON(doc)).toEqual(fromBytes)
  })

  test("JSON passes through; an empty or other field reads as an empty document", () => {
    expect(documentJSON(json)).toBe(json)
    expect(documentJSON(new Y.Doc())).toEqual({ type: "doc", content: [{ type: "paragraph" }] })
    const doc = prosemirrorJSONToYDoc(schema, json, "page")
    expect(documentJSON(doc, { field: "page" }).content).toHaveLength(2)
    expect(documentJSON(doc).content).toEqual([{ type: "paragraph" }])
  })
})
