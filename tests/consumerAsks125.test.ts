import { describe, expect, test } from "bun:test"
import { activeCount, clearAll, filterChips, inlineFilters, menuFilters, pick, type FilterBarFilter } from "../src/components/filterBar"
import { ratingAverage, ratingBars } from "../src/components/ratingSummary"
import { fitTabs, visibleTabCount } from "../src/components/tabs"
import { barRadius, barWidth } from "../src/components/chartBars"
import { graphiteLightTheme, graphiteLook, graphiteTheme } from "../src/look-graphite"
import { presets } from "../src/theme/presets"
import { themeEntries } from "../src/theme/useTheme"

describe("tabs overflow", () => {
  test("all fit: no More", () => {
    expect(fitTabs([80, 80, 80], 260, 60, 4)).toBe(3)
  })
  test("as many as leave room for More", () => {
    expect(fitTabs([80, 80, 80, 80], 300, 60, 4)).toBe(2)
    expect(fitTabs([80, 80], 50, 60, 4)).toBe(0)
  })
  test("More wearing a long active label takes more room", () => {
    expect(visibleTabCount([80, 80, 80, 160], 300, 60, 4, 3, 24)).toBe(1)
    expect(visibleTabCount([80, 80, 80, 160], 300, 60, 4, 0, 24)).toBe(2)
  })
})

describe("filter bar", () => {
  const filters: FilterBarFilter[] = [
    { key: "status", label: "Status", inline: true, options: [{ value: "a", label: "Active" }, { value: "e", label: "Expired" }] },
    { key: "branch", label: "Branch", inline: true, kind: "many", options: [{ value: "s", label: "Support" }, { value: "v", label: "Events" }] },
    { key: "rank", label: "Rank", inline: true, kind: "many", options: [{ value: "j", label: "Junior" }] },
    { key: "mine", label: "Only mine", kind: "toggle" },
  ]
  test("inline up to the cap, the rest in the menu", () => {
    expect(inlineFilters(filters, 2).map((f) => f.key)).toEqual(["status", "branch"])
    expect(menuFilters(filters, 2).map((f) => f.key)).toEqual(["rank", "mine"])
  })
  test("pick, toggle, many, clear", () => {
    let v = pick({}, filters[0]!, "a")
    expect(v.status).toBe("a")
    v = pick(v, filters[0]!, "a")
    expect(v.status).toBeNull()
    v = pick(pick(v, filters[1]!, "s"), filters[1]!, "v")
    expect(v.branch).toEqual(["s", "v"])
    v = pick(v, filters[3]!)
    expect(v.mine).toBe(true)
    expect(activeCount(filters, v)).toBe(2)
    expect(filterChips(filters, v).map((c) => c.text)).toEqual(["Branch: Support, Events", "Only mine"])
    expect(activeCount(filters, clearAll({ ...v, other: "kept" }, filters))).toBe(0)
    expect(clearAll({ other: "kept" }, filters).other).toBe("kept")
  })
})

describe("rating summary", () => {
  test("bars from the top score down, zeros filled in, array form too", () => {
    expect(ratingBars({ 5: 3, 1: 1 })).toEqual([
      { score: 5, count: 3 },
      { score: 4, count: 0 },
      { score: 3, count: 0 },
      { score: 2, count: 0 },
      { score: 1, count: 1 },
    ])
    expect(ratingBars([2, 1], 3).map((b) => b.count)).toEqual([2, 1, 0])
  })
  test("average", () => {
    expect(ratingAverage(ratingBars({ 5: 1, 3: 1 }))).toBe(4)
    expect(ratingAverage(ratingBars({}))).toBe(0)
  })
})

describe("soft bars", () => {
  test("wider and rounder than the default", () => {
    expect(barWidth(100, false, 1, true)).toBeGreaterThan(barWidth(100, false, 1))
    expect(barRadius(40, true)).toBe(12)
    expect(barRadius(40)).toBe(4)
  })
})

describe("graphite", () => {
  test("look: fill selection, spring motion, slide pill; its themes are presets", () => {
    expect(graphiteLook.selection).toBe("fill")
    expect(graphiteLook.motion).toBe("spring")
    expect(graphiteLook.pill).toBe("slide")
    expect(presets.graphite).toBe(graphiteTheme)
    expect(presets.graphiteLight).toBe(graphiteLightTheme)
    expect(graphiteTheme.shape.radiusCard).toBe(20)
  })
  test("every theme carries the derived inset, selection and tile tokens", () => {
    const vars = new Map(themeEntries(graphiteTheme))
    expect(vars.get("--color-surface-inset")).toContain("color-mix(")
    expect(vars.get("--color-selected")).toContain("color-mix(")
    expect(vars.get("--radius-tile")).toContain("--radius-card")
  })
})
