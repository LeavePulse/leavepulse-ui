/*
 * Which way a change went, and whether that is good: one rule for LpStat,
 * LpDelta and a table cell, so "down is good" (latency, errors, cost) means the
 * same everywhere instead of each place inventing its own polarity.
 */
export type DeltaDirection = "up" | "down" | "flat"

export function deltaDirection(delta: number | string | null | undefined, trend: DeltaDirection | "auto" = "auto"): DeltaDirection {
  if (trend !== "auto") return trend
  if (typeof delta === "number") return delta > 0 ? "up" : delta < 0 ? "down" : "flat"
  if (typeof delta === "string") return /^\s*\+/.test(delta) ? "up" : /^\s*[-−]/.test(delta) ? "down" : "flat"
  return "flat"
}

/** The tone of a change: success when it went the good way, danger when not, neutral when flat. */
export function deltaTone(direction: DeltaDirection, invert = false): "success" | "danger" | "neutral" {
  if (direction === "flat") return "neutral"
  return (invert ? direction === "down" : direction === "up") ? "success" : "danger"
}

/** A number with its sign, in the locale's digits: +2.4%, −3, 0 (12,4 in German). */
export function formatDelta(delta: number | string, suffix = "", locale?: string): string {
  if (typeof delta === "string") return delta
  if (!Number.isFinite(delta)) return "—"
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : ""
  // Two decimals at most: 0.1 + 0.2 is not 0.30000000000000004 on screen.
  const digits = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Math.abs(delta))
  return `${sign}${digits}${suffix}`
}
