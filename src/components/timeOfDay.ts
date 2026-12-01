/*
 * Time of day as the kit's time pieces hand it around: the "HH:mm" string a
 * native `<input type="time">` produces, and minutes since midnight to do
 * arithmetic on. Shared by LpTimeField (segments) and LpTimeScrubber (ruler),
 * so both read and write the model the same way.
 */

export const MINUTES_PER_DAY = 24 * 60

/** Minutes since midnight from "HH:mm" (seconds ignored), or undefined for anything else. */
export function parseTimeOfDay(value: string | null | undefined): number | undefined {
  const match = /^(\d{2}):(\d{2})/.exec(value || "")
  if (!match) return undefined
  const h = Number(match[1])
  const m = Number(match[2])
  return h < 24 && m < 60 ? h * 60 + m : undefined
}

/** "HH:mm" from hour and minute. */
export function timeOfDay(hour: number, minute: number): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${pad(hour)}:${pad(minute)}`
}

/** "HH:mm" from minutes since midnight, wrapped into one day. */
export function formatTimeOfDay(minutes: number): string {
  const m = ((Math.round(minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  return timeOfDay(Math.floor(m / 60), m % 60)
}

/** How a reader sees the time: "18:30" on a 24-hour clock, "6:30 PM" (per locale) on a 12-hour one. */
export function displayTimeOfDay(minutes: number, hourCycle: 12 | 24 = 24, locale?: string): string {
  if (hourCycle === 24) return formatTimeOfDay(minutes)
  const m = ((Math.round(minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", hourCycle: "h12", timeZone: "UTC" }).format(
    new Date(Date.UTC(2000, 0, 1, Math.floor(m / 60), m % 60)),
  )
}
