/*
 * LpEventCalendar's dates: what day an event's value is, whether it has a
 * time, and how timed events that overlap share a day's column in the week
 * grid. Kept out of the component so they can be tested on their own.
 */

/** The fields of an event these helpers read. */
export interface DatedEvent {
  start: Date | string | number
  end?: Date | string | number
  allDay?: boolean
}

export const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/

/* A day as local midnight. A bare "2026-03-10" is the app's calendar day, not
   UTC midnight: read by Date it landed on the 9th anywhere west of UTC. */
export function startOfDay(v: Date | string | number): Date {
  const iso = typeof v === "string" ? DATE_ONLY.exec(v) : null
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]))
  const d = new Date(v)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

/** Whether an event spans whole days: `allDay`, or a start given as a bare date. */
export function isAllDay(event: DatedEvent): boolean {
  if (event.allDay !== undefined) return event.allDay
  return typeof event.start === "string" && DATE_ONLY.test(event.start)
}

/** Minutes a timed event lasts when it has no `end`. */
export const DEFAULT_MINUTES = 60

/** A timed event's start and end as moments (an `end` before the start, or none, lasts DEFAULT_MINUTES). */
export function eventSpan(event: DatedEvent): { start: Date; end: Date } {
  const start = new Date(event.start)
  const end = event.end != null ? new Date(event.end) : null
  return { start, end: end && end > start ? end : new Date(start.getTime() + DEFAULT_MINUTES * 60_000) }
}

/** A timed event's place on one day: minutes from midnight, and its column among the ones it overlaps. */
export interface DayPlacement<E> {
  event: E
  /** Minutes from the day's midnight to the start, clipped to the day. */
  from: number
  /** Minutes from the day's midnight to the end, clipped to the day. */
  to: number
  /** Column among overlapping events, from 0. */
  column: number
  /** How many columns the overlapping group it belongs to needs. */
  columns: number
  /** It began on an earlier day. */
  continued: boolean
  /** It goes on past this day. */
  continues: boolean
}

/**
 * Places the timed events that touch `day`: each gets minutes on that day
 * and a column, so events that overlap sit side by side and a group of them
 * shares the day's width evenly (the first free column, as calendars do).
 */
export function layoutDay<E extends DatedEvent>(events: E[], day: Date): DayPlacement<E>[] {
  const dayStart = startOfDay(day).getTime()
  const dayEnd = addDays(startOfDay(day), 1).getTime()
  const placed = events
    .filter((event) => !isAllDay(event))
    .map((event) => ({ event, ...eventSpan(event) }))
    .filter(({ start, end }) => start.getTime() < dayEnd && end.getTime() > dayStart)
    .map(({ event, start, end }) => ({
      event,
      from: Math.max(0, (start.getTime() - dayStart) / 60_000),
      to: Math.min(24 * 60, (end.getTime() - dayStart) / 60_000),
      column: 0,
      columns: 1,
      continued: start.getTime() < dayStart,
      continues: end.getTime() > dayEnd,
    }))
    .sort((a, b) => a.from - b.from || b.to - a.to)
  let group: typeof placed = []
  let groupEnd = -1
  const close = () => {
    const columns = Math.max(1, ...group.map((p) => p.column + 1))
    for (const p of group) p.columns = columns
    group = []
  }
  for (const p of placed) {
    if (p.from >= groupEnd) {
      close()
      groupEnd = -1
    }
    const taken = new Set(group.filter((q) => q.to > p.from).map((q) => q.column))
    let column = 0
    while (taken.has(column)) column++
    p.column = column
    group.push(p)
    groupEnd = Math.max(groupEnd, p.to)
  }
  close()
  return placed
}

/** The whole-day events on `day` (an event over several days is on each). */
export function allDayOn<E extends DatedEvent>(events: E[], day: Date): E[] {
  const key = startOfDay(day).getTime()
  return events.filter((event) => {
    if (!isAllDay(event)) return false
    return startOfDay(event.start).getTime() <= key && startOfDay(event.end ?? event.start).getTime() >= key
  })
}

/** The seven days of the week `anchor` is in, starting on weekday `firstDay` (0 Sunday). */
export function weekOf(anchor: Date, firstDay: number): Date[] {
  const start = addDays(startOfDay(anchor), -((anchor.getDay() - firstDay + 7) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}
