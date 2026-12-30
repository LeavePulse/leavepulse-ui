/*
 * LpTimeLanes' arithmetic: what step its axis takes, where the marks fall, and
 * how items that overlap share a lane. Kept out of the component so it can be
 * tested on its own.
 */
import { toEpoch } from "./timeSpan"

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const STEPS = [1, 2, 5, 10, 15, 30].flatMap((n) => [n * SECOND]).concat(
  [1, 2, 5, 10, 15, 30].map((n) => n * MINUTE),
  [1, 2, 3, 6, 12].map((n) => n * HOUR),
  [1, 2, 7, 14, 28, 91, 182, 364].map((n) => n * DAY),
)

/** The smallest round step whose marks stand at least `gap` px apart. */
export function axisStep(span: number, width: number, gap = 84): number {
  const least = (span / Math.max(1, width)) * gap
  return STEPS.find((step) => step >= least) ?? STEPS.at(-1)!
}

/** How far the zone's clock is ahead of UTC at a moment, in ms. */
export function zoneOffset(at: number, timeZone?: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(at)
  const of = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const wall = Date.UTC(of("year"), of("month") - 1, of("day"), of("hour"), of("minute"), of("second"))
  return Math.round((wall - at) / MINUTE) * MINUTE
}

/**
 * The marks of an axis: round times on the zone's own clock, so days begin at
 * its midnight on both sides of a clock change. Weeks begin on `weekStart`.
 */
export function axisMarks(from: number, to: number, step: number, timeZone?: string, weekStart: 0 | 1 = 1): number[] {
  if (!(to > from) || !(step > 0)) return []
  // The epoch was a Thursday.
  const base = step >= 7 * DAY ? (weekStart === 1 ? 4 : 3) * DAY : 0
  const marks: number[] = []
  let wall = Math.ceil((from + zoneOffset(from, timeZone) - base) / step) * step + base
  // A clock put back shows an hour twice, one put forward skips one: neither may repeat or stall the walk.
  for (let i = 0; i < 1000; i++, wall += step) {
    const guess = wall - zoneOffset(wall, timeZone)
    const at = wall - zoneOffset(guess, timeZone)
    if (at > to) break
    if (at >= from && at > (marks.at(-1) ?? -Infinity)) marks.push(at)
  }
  return marks
}

export interface TimeSpanned {
  start: Date | string | number
  end?: Date | string | number | null
}

/** An item's start and end in ms. Without an `end` it is still going, so it ends now. */
export function itemSpan(item: TimeSpanned, now: number): { start: number; end: number; open: boolean } {
  const start = toEpoch(item.start)
  const end = toEpoch(item.end)
  const open = !Number.isFinite(end)
  return { start, end: Math.max(start, open ? now : end), open }
}

/**
 * Which row of a lane each item takes, so that none covers another: the first
 * row that is free by its start. The answer is in the order of `spans`.
 */
export function stackItems(spans: readonly { start: number; end: number }[]): { rows: number[]; count: number } {
  const free: number[] = []
  const rows = new Array<number>(spans.length).fill(0)
  const order = spans.map((_, i) => i).sort((a, b) => spans[a]!.start - spans[b]!.start || spans[b]!.end - spans[a]!.end)
  for (const i of order) {
    const { start, end } = spans[i]!
    let row = free.findIndex((until) => until <= start)
    if (row < 0) row = free.length
    free[row] = end
    rows[i] = row
  }
  return { rows, count: Math.max(1, free.length) }
}
