// Shared by the preview entries that came from status.ts.

// Status and data: components built from ideas seen in other kits, written from scratch.
// Each array lands in the section it is named after (see registry.ts).
export const MIN = 60_000

export const HOUR = 60 * MIN

export const DAY = 24 * HOUR

// Dates for the examples, fixed when the page loads so they age while it is
// open, which is exactly what LpRelativeTime is for.
export const loadedAt = Date.now()
