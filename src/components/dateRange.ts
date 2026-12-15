import {
  type CalendarDate,
  endOfMonth,
  getLocalTimeZone,
  parseDate,
  startOfMonth,
  today,
} from "@internationalized/date"

/*
 * Date ranges as the kit models them: two ISO "YYYY-MM-DD" strings, inclusive
 * on both ends, the same shape LpDatePicker uses for a single day. Presets are
 * plain functions so a consumer can add "This quarter" or "Year to date"
 * without the kit knowing about it.
 */
export interface DateRange {
  start: string
  end: string
}

export interface DateRangePreset {
  label: string
  range: () => DateRange
}

export interface DateRangePresetLabels {
  today: string
  last7: string
  last30: string
  thisMonth: string
  lastMonth: string
}

function span(start: CalendarDate, end: CalendarDate): DateRange {
  return { start: start.toString(), end: end.toString() }
}

/** The default preset list. `now` is injectable so the set can be tested. */
export function defaultRangePresets(
  labels: DateRangePresetLabels,
  now: () => CalendarDate = () => today(getLocalTimeZone()),
): DateRangePreset[] {
  return [
    { label: labels.today, range: () => span(now(), now()) },
    { label: labels.last7, range: () => span(now().subtract({ days: 6 }), now()) },
    { label: labels.last30, range: () => span(now().subtract({ days: 29 }), now()) },
    { label: labels.thisMonth, range: () => span(startOfMonth(now()), endOfMonth(now())) },
    {
      label: labels.lastMonth,
      range: () => {
        const previous = now().subtract({ months: 1 })
        return span(startOfMonth(previous), endOfMonth(previous))
      },
    },
  ]
}

export function parseIsoDay(iso: string | undefined): CalendarDate | undefined {
  if (!iso) return undefined
  try {
    return parseDate(iso.slice(0, 10))
  } catch {
    return undefined
  }
}

/** A range with both ends parsed and in order, or undefined. */
export function normalizeRange(range: Partial<DateRange> | undefined): DateRange | undefined {
  const start = parseIsoDay(range?.start)
  const end = parseIsoDay(range?.end)
  if (!start || !end) return undefined
  return start.compare(end) <= 0 ? span(start, end) : span(end, start)
}

export function sameRange(a: Partial<DateRange> | undefined, b: Partial<DateRange> | undefined): boolean {
  const x = normalizeRange(a)
  const y = normalizeRange(b)
  return !!x && !!y && x.start === y.start && x.end === y.end
}

/** Clip a preset to the allowed bounds; undefined when nothing of it is left. */
export function clampRange(range: DateRange, min?: string, max?: string): DateRange | undefined {
  const r = normalizeRange(range)
  if (!r) return undefined
  const start = min && r.start < min ? min : r.start
  const end = max && r.end > max ? max : r.end
  return start <= end ? { start, end } : undefined
}

/**
 * "Jun 3 – 18, 2026" style text: Intl's own range formatting collapses the
 * shared month and year, which is how a range reads naturally in every locale.
 */
export function formatRange(
  range: DateRange,
  locale?: string,
  format: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" },
): string {
  const start = parseIsoDay(range.start)
  const end = parseIsoDay(range.end)
  if (!start || !end) return ""
  const zone = "UTC"
  const fmt = new Intl.DateTimeFormat(locale, { ...format, timeZone: zone })
  return fmt.formatRange(start.toDate(zone), end.toDate(zone))
}

export interface ReshapeRules {
  /** Whether the moving end may land on this day (min, max, disabled). */
  allowed?: (iso: string) => boolean
  /** Days a range may not include. */
  unavailable?: (iso: string) => boolean
  /** Longest range, in days, counting both ends. */
  maximumDays?: number
}

/**
 * The range one end makes when it is dragged to `moving` while the other stays
 * at `anchor`; passing the anchor flips which end is which. Null when the result
 * would break a rule, so a drag simply does not follow onto that day.
 */
export function reshapeRange(anchor: string, moving: string, rules: ReshapeRules = {}): DateRange | null {
  const a = parseIsoDay(anchor)
  const m = parseIsoDay(moving)
  if (!a || !m) return null
  if (rules.allowed && !rules.allowed(m.toString())) return null
  const [start, end] = a.compare(m) <= 0 ? [a, m] : [m, a]
  if (rules.maximumDays && end.compare(start) + 1 > rules.maximumDays) return null
  if (rules.unavailable) {
    for (let d = start; d.compare(end) <= 0; d = d.add({ days: 1 })) {
      if (rules.unavailable(d.toString())) return null
    }
  }
  return { start: start.toString(), end: end.toString() }
}

/*
 * Single-day shortcuts for LpDatePicker, the counterpart of the range presets.
 * A preset is a function rather than a date so "Today" stays today in a tab
 * left open past midnight, and an app can add "Next Monday" or "End of
 * quarter" without the kit knowing about it.
 */
export interface DatePreset {
  label: string
  date: () => string
}

export interface DatePresetLabels {
  today: string
  tomorrow: string
  inWeek: string
}

/** The default single-day presets. `now` is injectable so the set can be tested. */
export function defaultDatePresets(
  labels: DatePresetLabels,
  now: () => CalendarDate = () => today(getLocalTimeZone()),
): DatePreset[] {
  return [
    { label: labels.today, date: () => now().toString() },
    { label: labels.tomorrow, date: () => now().add({ days: 1 }).toString() },
    { label: labels.inWeek, date: () => now().add({ weeks: 1 }).toString() },
  ]
}

export interface DayRules {
  min?: string
  max?: string
  isDisabled?: (iso: string) => boolean
  isDateUnavailable?: (iso: string) => boolean
}

/**
 * Whether a single day may be picked under the calendar's rules. A preset that
 * lands outside them is shown disabled rather than clamped: unlike a range, a
 * day has nothing to trim, and "Tomorrow" quietly becoming another day would be
 * a lie.
 */
export function dayAllowed(iso: string, rules: DayRules = {}): boolean {
  const day = parseIsoDay(iso)
  if (!day) return false
  const value = day.toString()
  if (rules.min && value < rules.min.slice(0, 10)) return false
  if (rules.max && value > rules.max.slice(0, 10)) return false
  if (rules.isDisabled?.(value)) return false
  return !rules.isDateUnavailable?.(value)
}

export interface RangeRules extends DayRules {
  /** Longest range, in days, counting both ends. */
  maximumDays?: number
}

/**
 * A preset's range under the same rules as one picked on the calendar: trimmed
 * to min/max, then refused if either end is a disabled day, it is longer than
 * maximumDays, or a day inside it is unavailable. A preset that breaks them is
 * shown disabled instead of writing a range the calendar would never allow.
 */
export function allowedRange(range: DateRange, rules: RangeRules = {}): DateRange | undefined {
  const trimmed = clampRange(range, rules.min, rules.max)
  if (!trimmed) return undefined
  const end = (iso: string) => !rules.isDisabled?.(iso)
  if (!end(trimmed.start)) return undefined
  return (
    reshapeRange(trimmed.start, trimmed.end, {
      allowed: end,
      unavailable: rules.isDateUnavailable,
      maximumDays: rules.maximumDays,
    }) ?? undefined
  )
}

/** Today in `zone` (the browser's by default), as the calendars write a day. */
export function todayIso(zone: string = getLocalTimeZone()): string {
  return today(zone).toString()
}

function isoDay(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || year < 1) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCMonth() !== month - 1) return null
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

/**
 * The day in a pasted text, as "YYYY-MM-DD", or null. Reads ISO (a time after
 * it is ignored), day-first with dots ("02.12.2026", as most of Europe writes
 * it), and what the browser's own date parser takes with a month name or
 * slashes ("Dec 2, 2026", "12/2/2026"). A bare number is not a date.
 */
export function dayFromText(text: string): string | null {
  const t = text.trim()
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[T\s])/.exec(t)
  if (iso) return isoDay(Number(iso[1]), Number(iso[2]), Number(iso[3]))
  const dotted = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(t)
  if (dotted) return isoDay(Number(dotted[3]), Number(dotted[2]), Number(dotted[1]))
  if (!/[a-z]|\//i.test(t)) return null
  const parsed = Date.parse(t)
  if (Number.isNaN(parsed)) return null
  const d = new Date(parsed)
  return isoDay(d.getFullYear(), d.getMonth() + 1, d.getDate())
}

/** A day written out in full for the reader ("2 December 2026"), for copying. */
export function formatDay(iso: string, locale?: string): string {
  const day = parseIsoDay(iso)
  return day ? new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(day.toDate("UTC")) : ""
}

/** The week around a day, Monday to Sunday: a range calendar menu's "This week". */
export function weekOf(iso: string): DateRange | undefined {
  const day = parseIsoDay(iso)
  if (!day) return undefined
  const monday = day.subtract({ days: (day.toDate("UTC").getUTCDay() + 6) % 7 })
  return span(monday, monday.add({ days: 6 }))
}

/** The month around a day, first to last: "This month". */
export function monthOf(iso: string): DateRange | undefined {
  const day = parseIsoDay(iso)
  return day ? span(startOfMonth(day), endOfMonth(day)) : undefined
}
