import { describe, expect, test } from "bun:test"
import { axisMarks, axisStep, itemSpan, stackItems, zoneOffset } from "../src/components/timeLanes"

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

describe("time lanes", () => {
  test("the axis takes a round step its labels have room for", () => {
    expect(axisStep(90 * MIN, 900)).toBe(10 * MIN)
    expect(axisStep(90 * MIN, 300)).toBe(30 * MIN)
    expect(axisStep(DAY, 900)).toBe(3 * HOUR)
    expect(axisStep(30 * DAY, 900)).toBe(7 * DAY)
    expect(axisStep(DAY, 0)).toBeGreaterThan(DAY)
  })

  test("marks stand on the zone's own round times", () => {
    const from = Date.UTC(2026, 5, 1, 0, 10)
    expect(axisMarks(from, from + 3 * HOUR, HOUR, "UTC")).toEqual([1, 2, 3].map((h) => Date.UTC(2026, 5, 1, h)))
    // Kolkata is five and a half hours ahead: its round hours are half past in UTC.
    expect(axisMarks(from, from + HOUR, HOUR, "Asia/Kolkata")).toEqual([Date.UTC(2026, 5, 1, 0, 30)])
    expect(zoneOffset(from, "Asia/Kolkata")).toBe(5.5 * HOUR)
  })

  test("days begin at midnight on both sides of a clock change", () => {
    const from = Date.UTC(2026, 2, 27, 23)
    const marks = axisMarks(from, from + 3 * DAY, DAY, "Europe/Kyiv")
    expect(marks.map((at) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Kyiv", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at))).toEqual(["29, 00:00", "30, 00:00", "31, 00:00"])
  })

  test("weeks begin on the day the app's calendars do", () => {
    const from = Date.UTC(2026, 11, 1)
    expect(new Date(axisMarks(from, from + 14 * DAY, 7 * DAY, "UTC")[0]!).getUTCDay()).toBe(1)
    expect(new Date(axisMarks(from, from + 14 * DAY, 7 * DAY, "UTC", 0)[0]!).getUTCDay()).toBe(0)
  })

  test("a window with no length has no marks", () => {
    expect(axisMarks(5, 5, HOUR)).toEqual([])
  })

  test("an item with no end is still going", () => {
    expect(itemSpan({ start: 10 }, 50)).toEqual({ start: 10, end: 50, open: true })
    expect(itemSpan({ start: 10, end: 20 }, 50)).toEqual({ start: 10, end: 20, open: false })
    expect(itemSpan({ start: 90 }, 50).end).toBe(90)
  })

  test("items that overlap take rows of their own, and a freed row is used again", () => {
    expect(stackItems([{ start: 0, end: 10 }, { start: 5, end: 8 }, { start: 8, end: 12 }, { start: 10, end: 11 }])).toEqual({ rows: [0, 1, 1, 0], count: 2 })
    expect(stackItems([])).toEqual({ rows: [], count: 1 })
  })
})
