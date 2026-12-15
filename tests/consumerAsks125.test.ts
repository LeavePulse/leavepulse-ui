import { describe, expect, test } from "bun:test"
import { headingSection, type UiNode } from "../src/composables/uiTree"
import { codeLangOf, inline, inlineText, parseMarkdown, safeHref, type MdBlock } from "../src/components/markdown"
import { chipFileKey, isPictureFile } from "../src/components/chipFile"
import { isTextField } from "../src/components/fieldSelection"

const para = (b: MdBlock | undefined) => (b && b.t === "p" ? b.c : [])

describe("markdown blocks", () => {
  test("headings, paragraphs, quotes, rules and fences", () => {
    const out = parseMarkdown("# Title\n\nText\nnext line\n\n> quoted\n\n---\n\n```ts\nconst a = 1\n```")
    expect(out.map((b) => b.t)).toEqual(["h", "p", "quote", "hr", "code"])
    expect(out[0]).toMatchObject({ t: "h", level: 1 })
    expect(para(out[1]).map((n) => n.t)).toEqual(["text", "br", "text"])
    expect(out[4]).toEqual({ t: "code", lang: "ts", v: "const a = 1", open: false })
  })
  test("lists nest, ordered lists keep their start, loose lists are told apart", () => {
    const [ul, ol] = parseMarkdown("- a\n- b\n  - c\n\n3. x\n4. y")
    expect(ul).toMatchObject({ t: "list", ordered: false, tight: true })
    if (ul?.t !== "list") throw new Error("list")
    expect(ul.items[1]!.map((b) => b.t)).toEqual(["p", "list"])
    expect(ol).toMatchObject({ t: "list", ordered: true, start: 3 })
    const loose = parseMarkdown("- a\n\n- b")[0]
    expect(loose).toMatchObject({ t: "list", tight: false })
  })
  test("breaks off joins lines with a space", () => {
    expect(inlineText(para(parseMarkdown("a\nb", { breaks: false })[0]))).toBe("a b")
  })
})

describe("markdown inline", () => {
  test("marks, code, links, bare URLs and mentions", () => {
    const nodes = inline("**b** *i* ~~s~~ `c` [l](https://x.y/a_(b)) https://e.com/p. @mira snake_case_word 2 * 3")
    expect(nodes.filter((n) => n.t !== "text").map((n) => n.t)).toEqual(["strong", "em", "del", "code", "link", "link", "mention"])
    expect(nodes.find((n) => n.t === "link")).toMatchObject({ href: "https://x.y/a_(b)" })
    expect(inlineText(nodes)).toContain("snake_case_word 2 * 3")
    expect(inlineText(nodes)).toContain("https://e.com/p.")
  })
  test("a custom mention pattern, or none", () => {
    expect(inline("hi <@123>", { mention: /<@\d+>/ }).at(-1)).toEqual({ t: "mention", v: "<@123>" })
    expect(inline("hi @bob", { mention: false }).every((n) => n.t === "text")).toBe(true)
  })
  test("escapes stay literal", () => {
    expect(inlineText(inline("\\*not\\*"))).toBe("*not*")
  })
})

describe("markdown while streaming", () => {
  test("an unclosed fence is a code block so far", () => {
    expect(parseMarkdown("```py\nprint(1", { streaming: true })[0]).toEqual({ t: "code", lang: "py", v: "print(1", open: true })
  })
  test("unclosed bold, italic and code at the end read as meant; finished, they are literal", () => {
    expect(para(parseMarkdown("go **bol", { streaming: true })[0]).at(-1)).toMatchObject({ t: "strong" })
    expect(para(parseMarkdown("go *it", { streaming: true })[0]).at(-1)).toMatchObject({ t: "em" })
    expect(para(parseMarkdown("go `co", { streaming: true })[0]).at(-1)).toEqual({ t: "code", v: "co" })
    expect(inlineText(para(parseMarkdown("go **bol")[0]))).toBe("go **bol")
  })
  test("a half-written link shows its words without brackets", () => {
    expect(inlineText(para(parseMarkdown("see [the doc](htt", { streaming: true })[0]))).toBe("see the doc")
    expect(inlineText(para(parseMarkdown("see [the d", { streaming: true })[0]))).toBe("see the d")
  })
  test("only the end is read leniently: an unclosed mark in an earlier block stays literal", () => {
    const out = parseMarkdown("one **open\n\nsecond", { streaming: true })
    expect(inlineText(para(out[0]))).toBe("one **open")
  })
  test("a lone star at the end opens nothing", () => {
    expect(inlineText(para(parseMarkdown("2 *", { streaming: true })[0]))).toBe("2 *")
  })
  test("every prefix of a document parses without throwing", () => {
    const doc = "## Plan\n\n- **a** and `b`\n  1. [c](https://c.d)\n\n> q *e*\n\n```js\nx()\n```\n@m ~~s~~"
    for (let i = 0; i <= doc.length; i++) expect(() => parseMarkdown(doc.slice(0, i), { streaming: true })).not.toThrow()
  })
})

describe("markdown helpers", () => {
  test("safe links", () => {
    expect(safeHref("https://a.b")).toBe("https://a.b")
    expect(safeHref("/docs")).toBe("/docs")
    expect(safeHref("javascript:alert(1)")).toBeNull()
    expect(safeHref("data:text/html,x")).toBeNull()
  })
  test("fence languages map onto the highlighter's", () => {
    expect(codeLangOf("typescript")).toBe("ts")
    expect(codeLangOf("sh")).toBe("bash")
    expect(codeLangOf("cobol")).toBeUndefined()
    expect(codeLangOf("")).toBeUndefined()
  })
})

describe("file chips for sent files", () => {
  test("a picture by type or by name, and a key without bytes", () => {
    expect(isPictureFile({ name: "a.bin", type: "image/png" })).toBe(true)
    expect(isPictureFile({ name: "shot.JPG" })).toBe(true)
    expect(isPictureFile({ name: "plan.pdf" })).toBe(false)
    expect(chipFileKey({ name: "a", url: "u" })).toBe("u")
    expect(chipFileKey({ name: "a", key: "k", url: "u" })).toBe("k")
    expect(chipFileKey(new File(["x"], "f.txt", { lastModified: 5 }))).toBe("f.txt:1:5")
  })
})

describe("text fields for selection actions", () => {
  test("textareas and text inputs, not passwords or numbers", () => {
    const el = (tagName: string, type?: string) => ({ tagName, getAttribute: () => type ?? null })
    expect(isTextField(el("TEXTAREA"))).toBe(true)
    expect(isTextField(el("INPUT"))).toBe(true)
    expect(isTextField(el("INPUT", "search"))).toBe(true)
    expect(isTextField(el("INPUT", "password"))).toBe(false)
    expect(isTextField(el("INPUT", "number"))).toBe(false)
    expect(isTextField(el("DIV"))).toBe(false)
  })
})

import { choiceMarker } from "../src/components/options"
import { allDayOn, eventSpan, isAllDay, layoutDay, weekOf } from "../src/components/eventCalendar"

describe("choice markers", () => {
  test("letters run A..Z then AA, numbers count from one, a function is asked", () => {
    expect([0, 1, 2, 25, 26, 27, 51, 52].map((i) => choiceMarker("letter", i))).toEqual(["A", "B", "C", "Z", "AA", "AB", "AZ", "BA"])
    expect(choiceMarker("number", 0)).toBe("1")
    expect(choiceMarker((i) => ["i", "ii", "iii"][i]!, 2)).toBe("iii")
  })
})

describe("event calendar week", () => {
  const day = new Date(2026, 11, 15)
  test("a bare date is whole-day, a moment is timed, allDay overrides", () => {
    expect(isAllDay({ start: "2026-12-15" })).toBe(true)
    expect(isAllDay({ start: new Date(2026, 11, 15, 9) })).toBe(false)
    expect(isAllDay({ start: new Date(2026, 11, 15, 9), allDay: true })).toBe(true)
    expect(eventSpan({ start: new Date(2026, 11, 15, 9) }).end).toEqual(new Date(2026, 11, 15, 10))
  })
  test("overlapping events share the width, a later free one takes it whole", () => {
    const at = (h: number, m = 0) => new Date(2026, 11, 15, h, m)
    const placed = layoutDay(
      [
        { id: "a", start: at(9), end: at(11) },
        { id: "b", start: at(10), end: at(12) },
        { id: "c", start: at(10, 30), end: at(10, 45) },
        { id: "d", start: at(14), end: at(15) },
      ],
      day,
    )
    const by = Object.fromEntries(placed.map((p) => [p.event.id, p]))
    expect(by.a).toMatchObject({ from: 540, to: 660, column: 0, columns: 3 })
    expect(by.b).toMatchObject({ column: 1, columns: 3 })
    expect(by.c).toMatchObject({ column: 2, columns: 3 })
    expect(by.d).toMatchObject({ column: 0, columns: 1 })
  })
  test("an event over midnight is clipped to each day and marked", () => {
    const [p] = layoutDay([{ start: new Date(2026, 11, 14, 22), end: new Date(2026, 11, 15, 2) }], day)
    expect(p).toMatchObject({ from: 0, to: 120, continued: true, continues: false })
  })
  test("whole-day events land on every day they span; a week starts on its first day", () => {
    const events = [{ start: "2026-12-14", end: "2026-12-16" }, { start: "2026-12-17" }]
    expect(allDayOn(events, day)).toHaveLength(1)
    const week = weekOf(day, 1)
    expect(week[0]).toEqual(new Date(2026, 11, 14))
    expect(week[6]).toEqual(new Date(2026, 11, 20))
    expect(weekOf(day, 0)[0]).toEqual(new Date(2026, 11, 13))
  })
})

describe("markdown tables, both marks and underline", () => {
  test("***both*** is bold and italic", () => {
    expect(para(parseMarkdown("***both***")[0])).toEqual([{ t: "strong", c: [{ t: "em", c: [{ t: "text", v: "both" }] }] }])
  })
  test("__words__ is bold by default and underlined with the option", () => {
    expect(para(parseMarkdown("__w__")[0])[0]).toMatchObject({ t: "strong" })
    expect(para(parseMarkdown("__w__", { underline: true })[0])[0]).toMatchObject({ t: "u" })
  })
  test("a pipe table with alignment, escaped pipes and short rows", () => {
    const [table] = parseMarkdown("| A | B | C |\n|:--|:-:|--:|\n| 1 | a\\|b |\n| 2 | 3 | 4 |")
    expect(table).toMatchObject({ t: "table", align: ["left", "center", "right"] })
    if (table?.t !== "table") throw new Error("table")
    expect(table.rows).toHaveLength(2)
    expect(inlineText(table.rows[0]![1]!)).toBe("a|b")
    expect(inlineText(table.rows[0]![2]!)).toBe("")
  })
  test("a line with a pipe but no rule under it stays a paragraph", () => {
    expect(parseMarkdown("a | b")[0]).toMatchObject({ t: "p" })
  })
})

describe("headingSection", () => {
  const n = (id: string, role: string, name = "", children: UiNode[] = []): UiNode => ({ id, role, name, states: [], children })
  const tree = n("r", "main", "", [
    n("h1", "heading", "Идут сейчас"),
    n("b1", "button", "Дота клоз"),
    n("h2", "heading", "Скоро"),
    n("b2", "button", "Пазлы"),
    n("g", "group", "", [n("h3", "heading", "Ещё")]),
  ])
  test("takes the siblings after the heading up to the next heading", () => {
    const section = headingSection(tree, "Идут сейчас")
    expect(section.children.map((c) => c.id)).toEqual(["h1", "b1"])
    expect(headingSection(tree, "Скоро").children.map((c) => c.id)).toEqual(["h2", "b2"])
  })
  test("a heading alone in its header takes what follows the header", () => {
    const page = n("r", "document", "", [n("hd", "banner", "", [n("h", "heading", "Ивенты")]), n("m", "main", "", [n("x", "button", "Новый")])])
    expect(headingSection(page, "Ивенты").children.map((c) => c.id)).toEqual(["h", "m"])
  })
})
