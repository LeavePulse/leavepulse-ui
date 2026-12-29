import type { MeterTone } from "./meter"

/*
 * The states a service, a bot or a person can be in, and what each one looks
 * like. Named by meaning so a table of servers and a header pill agree on what
 * "degraded" is without each picking a colour.
 */
export type StatusKind =
  | "online"
  | "offline"
  | "degraded"
  | "down"
  | "maintenance"
  | "starting"
  | "applying"
  | "no-data"
  | "unknown"

export interface StatusLook {
  tone: MeterTone
  /**
   * Whether the light keeps breathing. Reserved for states IN MOTION
   * (starting: it will not stay like this) or that demand attention (down).
   * A pulse on every row would make the pulse mean nothing, so steady states
   * stay still, online included: it is where things are meant to rest.
   */
  pulse: boolean
  /**
   * Pulses given on arriving at this state from another one, then rest:
   * "it just came up" is news, "it is up" is not. Not on mount, so a page of
   * servers that are simply online loads still.
   */
  arrive?: number
}

export const STATUS_LOOK: Record<StatusKind, StatusLook> = {
  online: { tone: "ok", pulse: false, arrive: 3 },
  offline: { tone: "neutral", pulse: false },
  degraded: { tone: "warning", pulse: false },
  down: { tone: "danger", pulse: true },
  maintenance: { tone: "brand", pulse: false },
  starting: { tone: "brand", pulse: true },
  applying: { tone: "brand", pulse: true },
  "no-data": { tone: "neutral", pulse: false },
  unknown: { tone: "neutral", pulse: false },
}

/** A name for each status, as LpStatus shows and announces it. */
export type StatusLabels = Record<StatusKind, string>

export const STATUS_LABELS: StatusLabels = {
  online: "Online",
  offline: "Offline",
  degraded: "Degraded",
  down: "Down",
  maintenance: "Maintenance",
  starting: "Starting",
  applying: "Applying",
  "no-data": "No data",
  unknown: "Unknown",
}
