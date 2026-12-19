import { describe, expect, test } from "bun:test"
import { searchItems } from "../src/components/menuSearch"

const items = [
  { label: "Any" },
  { label: "Warning issued", keywords: ["strike", "sanction"], separatorBefore: true },
  { label: "Ban lifted", keywords: ["unban"] },
]

describe("searchItems", () => {
  test("an empty query keeps every row", () => {
    expect(searchItems(items, "  ")).toHaveLength(3)
  })
  test("matches labels and keywords, every word, any case", () => {
    expect(searchItems(items, "SANCTION").map((i) => i.label)).toEqual(["Warning issued"])
    expect(searchItems(items, "ban lif").map((i) => i.label)).toEqual(["Ban lifted"])
    expect(searchItems(items, "nothing")).toEqual([])
  })
  test("drops separators while searching", () => {
    expect(searchItems(items, "warn")[0]!.separatorBefore).toBe(false)
  })
})
