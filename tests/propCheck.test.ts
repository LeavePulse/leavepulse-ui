import { expect, test } from "bun:test"
import { hasAccessibleName, unknownAttributes, type NamedNode } from "../src/composables/propCheck"

const button = { tagName: "BUTTON", type: "", disabled: false, form: null, formAction: "" } as unknown as Element
const input = { tagName: "INPUT", autocomplete: "", readOnly: false, maxLength: 0 } as unknown as Element

test("a misspelt prop is reported", () => {
  expect(unknownAttributes(["text"], [button])).toEqual(["text"])
  expect(unknownAttributes(["categories"], [])).toEqual(["categories"])
})

test("no attributes and no elements report nothing beyond the attributes", () => {
  expect(unknownAttributes([], [button])).toEqual([])
  expect(unknownAttributes(["id", "class"], [])).toEqual([])
})

test("global, data, aria and listener attributes pass on any component", () => {
  expect(unknownAttributes(["data-testid", "aria-keyshortcuts", "onMouseenter", "title", "role"], [])).toEqual([])
})

test("an attribute the rendered element takes passes, in either spelling", () => {
  expect(unknownAttributes(["form", "type"], [button])).toEqual([])
  expect(unknownAttributes(["readonly", "maxlength", "max-length"], [input])).toEqual([])
})

test("an attribute forwarded to an inner element passes", () => {
  expect(unknownAttributes(["autocomplete"], [button, input])).toEqual([])
})

test("ignored names and patterns pass", () => {
  expect(unknownAttributes(["vendor-x", "x-tip"], [button], ["vendor-x", /^x-/])).toEqual([])
})

const text = (value: string) => ({ nodeType: 3, textContent: value, childNodes: [] })
const el = (attributes: Record<string, string>, ...children: NamedNode[]): NamedNode => ({
  nodeType: 1,
  textContent: null,
  childNodes: children,
  getAttribute: (name: string) => attributes[name] ?? null,
})

test("a button with words, a label or a title has a name", () => {
  expect(hasAccessibleName(el({}, text("Save")))).toBe(true)
  expect(hasAccessibleName(el({ "aria-label": "Delete" }, el({ "aria-hidden": "true" })))).toBe(true)
  expect(hasAccessibleName(el({ title: "Delete (Del)" }))).toBe(true)
  expect(hasAccessibleName(el({ "aria-labelledby": "row-3" }))).toBe(true)
  expect(hasAccessibleName(el({}, el({}, el({ "aria-label": "Pin" }))))).toBe(true)
})

test("an icon alone, a blank label or only a spinner's words is no name", () => {
  expect(hasAccessibleName(el({}, el({ "aria-hidden": "true" }, text("x"))))).toBe(false)
  expect(hasAccessibleName(el({ "aria-label": "  ", title: "" }, text(" ")))).toBe(false)
  expect(hasAccessibleName(el({}, el({ role: "status" }, text("Loading…"))))).toBe(false)
})
