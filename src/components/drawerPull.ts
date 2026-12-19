import { clamp } from "../composables/clamp"
import { DISMISS_RATIO, FLICK_VELOCITY, shouldDismiss, type GesturePoint } from "../composables/gesture"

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
export const SHEET_CLOSE_RATIO = DISMISS_RATIO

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

export interface SheetSnapRelease {
  /** How much of the sheet each snap point shows, px, smallest first. */
  snaps: number[]
  /** The snap point the drag started from. */
  index: number
  /** How much of the sheet shows at release, px. */
  visible: number
  /** Finger velocity toward the sheet's edge (closing), px/ms. */
  velocity: number
  /** The sheet may be swiped shut. */
  closable: boolean
  ratio?: number
}

/**
 * Where a released snap sheet comes to rest: a snap point's index, or
 * `close`. Below the smallest point it closes by the sheet rule (past `ratio`
 * of that point or flung toward the edge). A flick moves one point on in its
 * direction; a slow release rests on the nearest point.
 */
export function sheetSnapAfter({ snaps, index, visible, velocity, closable, ratio = SHEET_CLOSE_RATIO }: SheetSnapRelease): number | "close" {
  if (!snaps.length) return closable ? "close" : 0
  const smallest = snaps[0]!
  if (closable && visible < smallest && shouldDismiss({ offset: smallest - visible, velocity, size: smallest, ratio })) return "close"
  if (Math.abs(velocity) >= FLICK_VELOCITY && Math.abs(visible - snaps[index]!) > 4) {
    const step = velocity > 0 ? -1 : 1
    return clamp(index + step, 0, snaps.length - 1)
  }
  let best = 0
  for (let i = 1; i < snaps.length; i++) if (Math.abs(snaps[i]! - visible) < Math.abs(snaps[best]! - visible)) best = i
  return best
}
