import { shouldDismiss, type GesturePoint } from "../composables/gesture"

/*
 * Where a pull may open a side drawer, decided from numbers so each rule is
 * tested without a browser (LpDrawer's `pullFrom`, `edgeSize` and the system
 * gesture inset).
 *
 * Android's gesture navigation owns a strip along each side of the screen:
 * a swipe that starts there is the system's Back. A native wrapper that knows
 * the strip's width sets `--lp-gesture-inset-left` / `--lp-gesture-inset-right`
 * and the edge zone starts past it. `anywhere` gives up the edge altogether: a
 * clearly sideways pan from any point of the page opens the drawer. `off` opens
 * it by no pull at all.
 */

/** Where a pull that opens the drawer may start; `off` turns the pull off. */
export type PullFrom = "edge" | "anywhere" | "off"

/* An `anywhere` pull is sideways only past this travel, and by this much more than it is down. */
export const ANYWHERE_SLOP = 10
export const ANYWHERE_RATIO = 1.5

/**
 * Whether a touch `inward` px from the drawer's edge of the screen may start a
 * pull: never inside the system's strip (`inset`), and from `edge` only within
 * `edgeSize` past it.
 */
export function pullStarts(from: PullFrom, inward: number, edgeSize: number, inset: number): boolean {
  if (from === "off" || inward < inset) return false
  return from === "anywhere" || inward <= inset + edgeSize
}

/**
 * What an `anywhere` pan has become so far: `pull` once it is clearly
 * sideways, `reject` once it is more down than across (a scroll), `wait` until
 * it is either.
 */
export function anywhereLock(movement: GesturePoint, slop = ANYWHERE_SLOP, ratio = ANYWHERE_RATIO): "pull" | "reject" | "wait" {
  const ax = Math.abs(movement.x)
  const ay = Math.abs(movement.y)
  if (ay >= slop && ay >= ax) return "reject"
  if (ax >= slop && ax > ay * ratio) return "pull"
  return "wait"
}

/** A CSS length as px: `12px`, `1rem` (against `rootPx`) or a bare number; anything else is 0. */
export function cssPx(value: string, rootPx = 16): number {
  const text = value.trim()
  const n = Number.parseFloat(text)
  if (!Number.isFinite(n)) return 0
  if (text.endsWith("rem")) return n * rootPx
  if (text.endsWith("px") || /^-?[\d.]+$/.test(text)) return n
  return 0
}

/** A computed `touch-action` that keeps horizontal pans for the element itself (a slider, a swipe deck). */
export function ownsSideways(touchAction: string): boolean {
  const value = touchAction.trim()
  if (!value || value === "auto" || value === "manipulation") return false
  return !value.split(/\s+/).some((part) => part === "pan-x" || part === "pan-left" || part === "pan-right")
}

/** A bottom or top sheet closes on release past this share of its height, unless `closeThreshold` says otherwise. */
export const SHEET_CLOSE_RATIO = 0.25

export interface SheetRelease {
  /** The side the sheet comes from. */
  direction: "top" | "bottom"
  /** Pointer position along y where the drag started and where it ended, px. */
  from: number
  to: number
  /** Pointer velocity along y over the last moments, px/ms (from a velocity tracker, not the whole gesture). */
  velocity: number
  /** The sheet's height, px. */
  size: number
  ratio?: number
}

/**
 * Whether a released sheet drag closes it: past `ratio` of its height, or a
 * flick toward its edge at release. The speed is the finger's at the moment it
 * let go, so a drag that rests and then flicks still closes, and one that was
 * quick at first but stopped does not.
 */
export function sheetCloses({ direction, from, to, velocity, size, ratio = SHEET_CLOSE_RATIO }: SheetRelease): boolean {
  const sign = direction === "bottom" ? 1 : -1
  return shouldDismiss({ offset: (to - from) * sign, velocity: velocity * sign, size, ratio })
}
