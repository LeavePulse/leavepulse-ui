import { getLocalTimeZone } from "@internationalized/date"
import { computed, type ComputedRef } from "vue"
import { useLpConfig } from "./useLpConfig"

/**
 * How the app writes time, for every kit component at once (`lpConfig({ time })`):
 *
 * - `locale`: the language dates and times are written in (under a component's
 *   own `locale`, over reka's ConfigProvider and the browser's).
 * - `timeZone`: the IANA zone "today" and absolute times are in, when it is
 *   not the browser's (an app that works in its server's or its team's zone).
 * - `hourCycle`: 12 or 24, the default of time fields and of written times.
 * - `weekStart`: 0 (Sunday) or 1 (Monday), the first column of the calendars;
 *   unset, the locale decides where the kit can tell, else Sunday.
 */
export interface TimeConfig {
  locale?: string
  timeZone?: string
  hourCycle?: 12 | 24
  weekStart?: 0 | 1
}

export interface ResolvedTime {
  /** The configured zone, or the browser's. */
  timeZone: string
  /** Whether a zone was configured (otherwise Intl uses the browser's). */
  zoned: boolean
  hourCycle: 12 | 24 | undefined
  weekStart: 0 | 1 | undefined
}

/** The app's time settings with the browser's zone filled in. */
export function useTimeConfig(): ComputedRef<ResolvedTime> {
  const config = useLpConfig()
  return computed(() => {
    const time = config.value.time
    return {
      timeZone: time?.timeZone || getLocalTimeZone(),
      zoned: !!time?.timeZone,
      hourCycle: time?.hourCycle,
      weekStart: time?.weekStart,
    }
  })
}

/** The Intl hour-cycle option for 12 or 24, for an `Intl.DateTimeFormat` with hours. */
export function intlHourCycle(cycle: 12 | 24 | undefined): Pick<Intl.DateTimeFormatOptions, "hourCycle"> {
  return cycle ? { hourCycle: cycle === 12 ? "h12" : "h23" } : {}
}
