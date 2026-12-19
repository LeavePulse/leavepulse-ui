import { describe, expect, test } from "bun:test"
import { activeCount, clearFilter, filterChips, isSet, searchable, setField, type FilterBarFilter } from "../src/components/filterBar"

const who: FilterBarFilter = { key: "who", label: "Who", kind: "field", text: (v) => `@${String(v)}` }
const period: FilterBarFilter = {
  key: "period",
  label: "Period",
  kind: "field",
  text: (v) => {
    const range = v as { start?: string; end?: string }
    return `${range.start} – ${range.end}`
  },
}

describe("field filters", () => {
  test("a field's value is set, chipped with the app's words, and cleared", () => {
    let model = setField({}, who, "mira")
    model = setField(model, period, { start: "1 Dec", end: "7 Dec" })
    expect(activeCount([who, period], model)).toBe(2)
    expect(filterChips([who, period], model).map((c) => c.text)).toEqual(["Who: @mira", "Period: 1 Dec – 7 Dec"])
    model = clearFilter(model, who)
    expect(model.who).toBeNull()
    expect(activeCount([who, period], model)).toBe(1)
  })

  test("an object with nothing set in it does not filter, a filter's own `active` decides first", () => {
    expect(isSet({ start: null, end: undefined })).toBe(false)
    expect(isSet({ start: "1 Dec", end: null })).toBe(true)
    expect(isSet(new Date(Number.NaN))).toBe(false)
    expect(isSet(0, { key: "n", label: "N", kind: "field", active: (v) => typeof v === "number" })).toBe(true)
  })

  test("long option lists get a search, a filter's own `search` wins", () => {
    const options = Array.from({ length: 12 }, (_, i) => ({ value: String(i), label: `Option ${i}` }))
    expect(searchable({ key: "a", label: "A", options }, 12)).toBe(true)
    expect(searchable({ key: "a", label: "A", options: options.slice(0, 3) }, 12)).toBe(false)
    expect(searchable({ key: "a", label: "A", options: options.slice(0, 3), search: true }, 12)).toBe(true)
    expect(searchable({ key: "a", label: "A", options }, 0)).toBe(false)
  })
})
