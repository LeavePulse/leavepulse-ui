import { describe, expect, test } from "bun:test"
import { keepInside } from "../src/components/chartScales"

describe("a chart's x labels", () => {
  test("the last one ends inside the chart", () => {
    const x = keepInside(510, "10:40 PM", 522)
    expect(x + ("10:40 PM".length * 6.5) / 2).toBeLessThanOrEqual(522)
  })
  test("the first one starts inside it", () => expect(keepInside(8, "10:40 PM", 522)).toBe(26))
  test("one with room stays on its point", () => expect(keepInside(200, "10:40 PM", 522)).toBe(200))
  test("a chart narrower than the label centres it", () => expect(keepInside(8, "10:40 PM", 40)).toBe(20))
})
