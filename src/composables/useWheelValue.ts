import { onBeforeUnmount } from "vue"
import { wheelPixels } from "./gesture"

/*
 * The wheel on a control that holds a value along one axis (a slider, a
 * divider, a time ruler, a deck of cards). It only takes what the control can
 * use, so a page never gets stuck on a control the pointer happens to cross:
 * - A mouse wheel's notch is one step. Rolling down (or right) is toward more.
 * - A sideways wheel or touchpad swipe, or Shift + wheel, moves the value
 *   pixel for pixel along the control; once the fingers rest, `rest` settles it.
 * - An up/down touchpad swipe is the page's unless the control has focus.
 * - Ctrl + wheel is the browser's zoom and is never taken.
 * - Whatever the control cannot use (at an end, disabled) is left to the
 *   page: the event is cancelled only when the value moved.
 */

/** A pixel move that rests this long has ended: `rest` runs. */
export const WHEEL_REST = 120
/** Notches closer than this belong to one roll: `notchRest` runs after it. */
export const NOTCH_REST = 260

export type WheelKind = "notch" | "x" | "y"

/**
 * What a wheel event is, given its deltas already in pixels and whether Shift
 * turned a vertical roll sideways: a mouse notch (whole lines, as Firefox
 * reports them, or Chromium's even ~100px jumps with nothing sideways), or a
 * pixel move along x or y. Returns the kind and the move's delta (a notch's
 * sign is its direction).
 */
export function classifyWheel(dx: number, dy: number, deltaMode: number, rawY: number): { kind: WheelKind; delta: number } {
  if (Math.abs(dx) > Math.abs(dy)) return { kind: "x", delta: dx }
  if (deltaMode !== 0 || Math.abs(rawY) >= 40) return { kind: "notch", delta: dy }
  return { kind: "y", delta: dy }
}

export interface WheelValueOptions {
  /** False drops every wheel event to the page (disabled, mid-drag). */
  enabled?: () => boolean
  /** Px a page-mode delta stands for (the control's length; default 300). */
  page?: () => number
  /** Notches only step while the control has focus, so hovering one never hijacks the page's scroll (default false). */
  notchNeedsFocus?: boolean
  /** Takes an up/down touchpad swipe from the pointer alone, without focus: for a small button the wheel is meant for (a volume). */
  vertical?: boolean
  /** One step, +1 toward more. Return false when there is nowhere to go: the page keeps the event. */
  notch?: (dir: 1 | -1) => boolean
  /** Move by `delta` px along the control (`axis` says which wheel axis it came from). Return false when it could not move. */
  pixels?: (delta: number, axis: "x" | "y") => boolean
  /** WHEEL_REST ms after the last pixel move: snap to a step, spring back. */
  rest?: () => void
  /** NOTCH_REST ms after the last notch: forget an accumulated target. */
  notchRest?: () => void
}

/** A `wheel` handler for the control's root (bind it with `@wheel`, which Vue registers non-passive). */
export function useWheelValue(options: WheelValueOptions): (event: WheelEvent) => void {
  let restTimer: ReturnType<typeof setTimeout> | undefined
  let notchTimer: ReturnType<typeof setTimeout> | undefined
  onBeforeUnmount(() => {
    clearTimeout(restTimer)
    clearTimeout(notchTimer)
  })

  return (event) => {
    if (event.ctrlKey || options.enabled?.() === false) return
    const page = options.page?.() || 300
    let dx = wheelPixels(event.deltaX, event.deltaMode, page)
    let dy = wheelPixels(event.deltaY, event.deltaMode, page)
    if (event.shiftKey && !dx) {
      dx = dy
      dy = 0
    }
    const { kind, delta } = classifyWheel(dx, dy, event.deltaMode, event.deltaY)
    const el = event.currentTarget as Element | null
    const focused = !!el?.matches(":focus-within")

    if (kind === "notch") {
      if (!delta || (options.notchNeedsFocus && !focused) || !options.notch?.(delta > 0 ? 1 : -1)) return
      event.preventDefault()
      clearTimeout(notchTimer)
      notchTimer = setTimeout(() => options.notchRest?.(), NOTCH_REST)
      return
    }
    if (kind === "y" && !focused && !options.vertical) return
    if (!delta || !options.pixels?.(delta, kind)) return
    event.preventDefault()
    clearTimeout(restTimer)
    restTimer = setTimeout(() => options.rest?.(), WHEEL_REST)
  }
}
