import { onBeforeUnmount, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from "vue"
import { prefersReducedMotion } from "./easing"
import { GESTURE_CLAIM_EVENT, MENU_CLAIM_EVENT } from "./dragPress"
import {
  createDragSession,
  distance,
  HOLD_TO_DRAG_MS,
  LONG_PRESS_MS,
  pinchFrame,
  slopFor,
  type DragFrame,
  type DragSession,
  type GestureAxis,
  type GesturePoint,
  type PinchFrame,
  type SwipeOptions,
} from "./gesture"
import { isElement, nodeWindow } from "./realm"
import type { Direction } from "./spatialNav"

/*
 * One engine for pointer gestures: drag, swipe, pinch, long press and tap on
 * one element, decided the same way everywhere.
 *
 * - A press becomes a drag once it travels past the slop (more for a finger
 *   than for a mouse). Until then nothing is captured and nothing is
 *   prevented, so a button or link under the press still gets its click.
 * - With `axis: "x"` (or "y") a press whose first clear movement runs along
 *   the other axis is let go: the page scrolls as it would without us.
 *   `axis: "lock"` commits to whichever axis the movement first takes.
 * - Once dragging, the pointer is captured to the element (a touch moves its
 *   capture there from what it landed on; the release of that first capture
 *   bubbles up as a lostpointercapture and is not a lost drag), so the drag
 *   survives leaving the element and works inside an LpFrame; text selection
 *   is off, and the click
 *   the release produces is swallowed: a drag over a link does not follow it.
 * - A cancelled pointer (the browser took the touch for a scroll or a system
 *   gesture), a lost capture, a second finger or Escape end the drag with
 *   `cancelled`: nothing should be committed from it.
 * - Two fingers are a pinch, reported against the distance they started at.
 * - A long press fires after `longPress.delay` of staying within the slop,
 *   and the click that follows it is swallowed.
 * - With `holdToDrag`, a press (a finger by default) must first hold still
 *   for HOLD_TO_DRAG_MS: moving past the slop before that lets it go, so a
 *   swipe still scrolls the page. Once the hold lands the page stops scrolling
 *   under the finger and the drag starts when it moves on; a finger that keeps
 *   still is left to the context menu, which takes the press back. A mouse
 *   drags as soon as the hold lands, and a delay of 0 drags on the press.
 * - Velocity is measured over the last 100 ms, so a final jittery frame does
 *   not decide a flick. Release reports a swipe direction when the movement
 *   was one (see swipeDirection).
 *
 * Touch handling is the browser's until the element says otherwise with
 * `touch-action`: an element that pans by finger needs `touch-none` (or
 * `pan-y` for a sideways gesture inside a vertical page), or the browser takes
 * the touch for a scroll and cancels the pointer.
 */

export interface GestureState {
  event: PointerEvent
  pointerType: string
  /** Where the press started, client coordinates. */
  start: GesturePoint
  /** Where the pointer is now. */
  point: GesturePoint
  /** Travel since the press. */
  movement: GesturePoint
  /** Travel since the previous report. */
  delta: GesturePoint
  /** Px/ms over the last moments. */
  velocity: GesturePoint
  /** The axis the drag committed to, with `axis` set. */
  axis: GestureAxis | null
  /** Ms since the press. */
  elapsed: number
  /** A drag that ended without being completed: do not commit it. */
  cancelled: boolean
}

export interface GestureEnd extends GestureState {
  /** The swipe this release made, or null. */
  swipe: Direction | null
}

export interface GesturePinch extends PinchFrame {
  event: PointerEvent
}

export interface HoldToDrag {
  /** Which presses hold first. Default: a finger. */
  when?: (event: PointerEvent) => boolean
  /** How long, in ms. Default HOLD_TO_DRAG_MS; 0 drags on the press itself. */
  delay?: number | ((event: PointerEvent) => number)
  /** The hold landed: the press is the gesture's now. */
  onHold?: (event: PointerEvent) => void
  /** Released (or cancelled) after the hold without having dragged. */
  onHoldEnd?: (event: PointerEvent, cancelled: boolean) => void
}

export interface GestureOptions {
  /** Off while false; read on every press. */
  enabled?: MaybeRefOrGetter<boolean | undefined>
  /** Pointer types that may start a gesture. Default all. */
  pointerTypes?: readonly ("mouse" | "pen" | "touch")[]
  /** Restrict drags to an axis, or `lock` to the first one taken. */
  axis?: GestureAxis | "lock"
  /** Override the slop in px (default by pointer type). */
  threshold?: number
  /** Presses starting inside an element matching this selector are ignored. */
  ignore?: string
  /** Capture the pointer once dragging. Default true. */
  capture?: boolean
  /** Swallow the click a drag ends with. Default true; a function decides at release. */
  preventClick?: boolean | (() => boolean)
  /** Hold still before dragging (see above). */
  holdToDrag?: HoldToDrag
  /**
   * Once dragging, announce it from the pressed element (GESTURE_CLAIM_EVENT,
   * bubbling), so a gesture of an ancestor on the same press stands down.
   */
  claim?: boolean
  /**
   * Follow the press on its window rather than on the element: for a press
   * started from another element's handler (`handlers.onPointerdown(event)`)
   * whose later events may be stopped before they bubble up.
   */
  followWindow?: boolean
  /** Options for the swipe reported on release. */
  swipe?: SwipeOptions
  /** A press landed (before any threshold). Return false to ignore this press. */
  onPress?: (event: PointerEvent) => boolean | void
  onDragStart?: (state: GestureState) => void
  onDrag?: (state: GestureState) => void
  onDragEnd?: (state: GestureEnd) => void
  /** Released after a swipe; also reported on onDragEnd as `swipe`. */
  onSwipe?: (direction: Direction, state: GestureEnd) => void
  /** A press that never became a drag, released. */
  onTap?: (event: PointerEvent) => void
  onPinchStart?: (pinch: GesturePinch) => void
  onPinch?: (pinch: GesturePinch) => void
  onPinchEnd?: (pinch: GesturePinch & { cancelled: boolean }) => void
  /** A press held still for `delay` ms (default LONG_PRESS_MS); the click its release makes is swallowed. */
  longPress?: { delay?: MaybeRefOrGetter<number | undefined>; pointerTypes?: readonly ("mouse" | "pen" | "touch")[]; handler: (event: PointerEvent) => void }
}

export interface Gesture {
  /** True while a drag (past the slop) is in flight. */
  dragging: Ref<boolean>
  /** True while two pointers are pinching. */
  pinching: Ref<boolean>
  /** End whatever is in flight as cancelled. */
  cancel: () => void
  /** Bind these to the element when not using useGesture. */
  handlers: {
    onPointerdown: (event: PointerEvent) => void
    onPointermove: (event: PointerEvent) => void
    onPointerup: (event: PointerEvent) => void
    onPointercancel: (event: PointerEvent) => void
    onLostpointercapture: (event: PointerEvent) => void
    onClickCapture: (event: MouseEvent) => void
    onDragstart: (event: DragEvent) => void
    onContextmenu: (event: Event) => void
    /** Bind non-passive with `holdToDrag`: once the hold lands the page must not scroll. */
    onTouchmove: (event: TouchEvent) => void
    /** Bind to MENU_CLAIM_EVENT with `holdToDrag`: a menu that opened on the press takes it. */
    onMenuClaim: () => void
  }
  /** Detach window listeners and timers; useGesture calls it on unmount. */
  dispose: () => void
}

const CLICK_AFTER_HOLD_MS = 350
/** How far a held finger moves before it drags: one that keeps still leaves the press to the context menu. */
const ARMED_SLOP = 6

interface Press {
  id: number
  type: string
  el: HTMLElement
  session: DragSession
  dragging: boolean
  first: PointerEvent
  /** A press that holds first: whether the hold landed, and where the finger rested then. */
  hold: { landed: boolean; armed: GesturePoint | null; last: GesturePoint } | null
}

/** The engine without an element: bind `handlers` yourself (to compose with other handlers). */
export function createGesture(options: GestureOptions): Gesture {
  const dragging = ref(false)
  const pinching = ref(false)
  const pointers = new Map<number, GesturePoint>()
  let press: Press | null = null
  let pinchStart = 0
  let pinchLast: GesturePinch | null = null
  let swallow = false
  let swallowTimer = 0
  let holdTimer = 0
  let held = false
  let bodyStyle: { style: CSSStyleDeclaration; userSelect: string } | null = null
  let keyWindow: Window | null = null
  let pressTimer = 0
  let seen: Event | null = null
  let followed: Window | null = null

  const pt = (e: PointerEvent): GesturePoint => ({ x: e.clientX, y: e.clientY })

  function state(e: PointerEvent, p: Press, f: DragFrame, cancelled = false): GestureState {
    return { event: e, pointerType: p.type, start: f.start, point: f.point, movement: f.movement, delta: f.delta, velocity: f.velocity, axis: f.axis, elapsed: f.elapsed, cancelled }
  }

  /* Swallow the click a release makes. A long press may make none at all, so past `within` ms the next click is the user's own. */
  function clickSoon(win: Window, within = 0) {
    swallow = true
    win.clearTimeout(swallowTimer)
    swallowTimer = win.setTimeout(() => (swallow = false), within)
  }

  function stopHold() {
    if (holdTimer) window.clearTimeout(holdTimer)
    holdTimer = 0
    if (pressTimer) window.clearTimeout(pressTimer)
    pressTimer = 0
  }

  /* One event may reach the handlers twice, from the element and from the window. */
  function fresh(e: Event): boolean {
    if (seen === e) return false
    seen = e
    return true
  }

  const windowBindings: [string, EventListener][] = [
    ["pointermove", (e) => onPointermove(e as PointerEvent)],
    ["pointerup", (e) => onPointerup(e as PointerEvent)],
    ["pointercancel", (e) => onPointercancel(e as PointerEvent)],
  ]
  let clickWindow: Window | null = null
  const onWindowClick = (e: Event) => onClickCapture(e as MouseEvent)
  function follow(win: Window) {
    unfollow()
    followed = win
    for (const [name, fn] of windowBindings) win.addEventListener(name, fn)
    if (clickWindow === win) return
    clickWindow?.removeEventListener("click", onWindowClick, true)
    clickWindow = win
    win.addEventListener("click", onWindowClick, true)
  }
  function unfollow() {
    if (!followed) return
    for (const [name, fn] of windowBindings) followed.removeEventListener(name, fn)
    followed = null
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape" && dragging.value) {
      e.preventDefault()
      e.stopPropagation()
      cancel()
    }
  }

  function beginDrag(e: PointerEvent, p: Press, f: DragFrame) {
    if (options.claim) {
      const origin = isElement(p.first.target) && p.first.target.isConnected ? p.first.target : p.el
      origin.dispatchEvent(new (nodeWindow(origin).CustomEvent)(GESTURE_CLAIM_EVENT, { bubbles: true }))
    }
    p.dragging = true
    dragging.value = true
    stopHold()
    if (options.capture !== false) {
      try {
        p.el.setPointerCapture(p.id)
      } catch {}
    }
    const doc = p.el.ownerDocument
    bodyStyle = { style: doc.body.style, userSelect: doc.body.style.userSelect }
    doc.body.style.userSelect = "none"
    doc.getSelection()?.removeAllRanges()
    keyWindow = nodeWindow(p.el)
    keyWindow.addEventListener("keydown", onKey, true)
    options.onDragStart?.(state(e, p, f))
  }

  function release() {
    if (bodyStyle) bodyStyle.style.userSelect = bodyStyle.userSelect
    bodyStyle = null
    keyWindow?.removeEventListener("keydown", onKey, true)
    keyWindow = null
    dragging.value = false
  }

  function endPress(e: PointerEvent, cancelled: boolean) {
    const p = press
    if (!p) return
    press = null
    stopHold()
    if (p.el.hasPointerCapture?.(p.id)) {
      try {
        p.el.releasePointerCapture(p.id)
      } catch {}
    }
    if (!p.dragging) {
      release()
      if (held) {
        if (cancelled) swallow = false
        else clickSoon(nodeWindow(p.el), CLICK_AFTER_HOLD_MS)
        held = false
        if (p.hold?.landed) options.holdToDrag?.onHoldEnd?.(e, cancelled)
      } else if (!cancelled) options.onTap?.(e)
      unfollow()
      return
    }
    held = false
    const f = p.session.end(pt(e), e.timeStamp, options.swipe)
    const s = state(e, p, f, cancelled)
    const swipe = cancelled ? null : f.swipe
    const prevent = typeof options.preventClick === "function" ? options.preventClick() : options.preventClick !== false
    if (!cancelled && prevent) clickSoon(nodeWindow(p.el))
    release()
    unfollow()
    const end: GestureEnd = { ...s, swipe }
    options.onDragEnd?.(end)
    if (swipe) options.onSwipe?.(swipe, end)
  }

  function endPinch(e: PointerEvent, cancelled: boolean) {
    if (!pinching.value) return
    pinching.value = false
    pinchStart = 0
    if (pinchLast) options.onPinchEnd?.({ ...pinchLast, event: e, cancelled })
    pinchLast = null
  }

  function allowed(e: PointerEvent): boolean {
    if (toValue(options.enabled) === false) return false
    if (options.pointerTypes && !options.pointerTypes.includes(e.pointerType as "mouse")) return false
    if (e.pointerType === "mouse" && e.button !== 0) return false
    if (options.ignore && isElement(e.target) && e.target.closest(options.ignore)) return false
    return true
  }

  function onPointerdown(e: PointerEvent) {
    if (!allowed(e)) return
    pointers.set(e.pointerId, pt(e))
    if (pointers.size === 2 && (options.onPinch || options.onPinchStart)) {
      if (press) endPress(e, true)
      const [a, b] = [...pointers.values()] as [GesturePoint, GesturePoint]
      pinchStart = distance(a, b)
      pinching.value = true
      pinchLast = { ...pinchFrame(a, b, pinchStart), event: e }
      try {
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      } catch {}
      options.onPinchStart?.(pinchLast)
      return
    }
    if (pointers.size > 1 || press) return
    if (options.onPress?.(e) === false) {
      pointers.delete(e.pointerId)
      return
    }
    const el = e.currentTarget as HTMLElement
    held = false
    const ht = options.holdToDrag
    const holds = !!ht && (ht.when ? ht.when(e) : e.pointerType === "touch")
    const session = createDragSession(pt(e), e.timeStamp, holds ? { slop: 0 } : { slop: options.threshold ?? slopFor(e.pointerType), axis: options.axis })
    const p: Press = { id: e.pointerId, type: e.pointerType, el, session, dragging: false, first: e, hold: holds ? { landed: false, armed: null, last: pt(e) } : null }
    press = p
    if (options.followWindow) follow(nodeWindow(el))
    if (holds) {
      const delay = typeof ht!.delay === "function" ? ht!.delay(e) : (ht!.delay ?? HOLD_TO_DRAG_MS)
      const land = () => {
        pressTimer = 0
        if (press !== p || p.dragging) return
        p.hold!.landed = true
        held = true
        if (delay > 0) nodeWindow(el).navigator.vibrate?.(8)
        ht!.onHold?.(e)
        if (press !== p) return
        if (p.type !== "mouse" && delay > 0) {
          p.hold!.armed = p.hold!.last
          return
        }
        beginDrag(e, p, p.session.move(p.hold!.last, e.timeStamp))
      }
      if (delay <= 0) {
        if (e.pointerType === "mouse") e.preventDefault()
        land()
      } else pressTimer = window.setTimeout(land, delay)
      return
    }
    const lp = options.longPress
    if (lp && (!lp.pointerTypes || lp.pointerTypes.includes(e.pointerType as "mouse"))) {
      holdTimer = window.setTimeout(() => {
        holdTimer = 0
        if (!press || press.dragging) return
        held = true
        lp.handler(e)
      }, toValue(lp.delay) ?? LONG_PRESS_MS)
    }
  }

  function onPointermove(e: PointerEvent) {
    if (!fresh(e) || !pointers.has(e.pointerId)) return
    pointers.set(e.pointerId, pt(e))
    if (pinching.value && pointers.size >= 2) {
      const [a, b] = [...pointers.values()] as [GesturePoint, GesturePoint]
      pinchLast = { ...pinchFrame(a, b, pinchStart), event: e }
      options.onPinch?.(pinchLast)
      return
    }
    const p = press
    if (!p || e.pointerId !== p.id) return
    if (p.hold && !p.dragging) {
      const at = pt(e)
      p.hold.last = at
      if (!p.hold.landed) {
        if (distance(at, pt(p.first)) > slopFor(p.type)) letGo(p)
        return
      }
      if (!p.hold.armed || distance(at, p.hold.armed) <= ARMED_SLOP) return
      p.hold.armed = null
      const f = p.session.move(at, e.timeStamp)
      beginDrag(e, p, f)
      options.onDrag?.(state(e, p, f))
      return
    }
    const f = p.session.move(pt(e), e.timeStamp)
    if (f.phase === "rejected") {
      press = null
      pointers.delete(e.pointerId)
      stopHold()
      return
    }
    if (f.phase === "pending") return
    if (!p.dragging) {
      stopHold()
      if (held) return
      if (!options.onDrag && !options.onDragStart && !options.onDragEnd && !options.onSwipe) return
      beginDrag(e, p, f)
    }
    options.onDrag?.(state(e, p, f))
  }

  /* A press that went its own way before the gesture took it: the page has it. */
  function letGo(p: Press) {
    press = null
    pointers.delete(p.id)
    stopHold()
    unfollow()
  }

  function onPointerup(e: PointerEvent) {
    if (!fresh(e) || !pointers.delete(e.pointerId)) return
    if (pinching.value) {
      if (pointers.size < 2) endPinch(e, false)
      return
    }
    if (press?.id === e.pointerId) endPress(e, false)
  }

  function onPointercancel(e: PointerEvent) {
    if (!fresh(e) || !pointers.delete(e.pointerId)) return
    if (pinching.value) {
      endPinch(e, true)
      return
    }
    if (press?.id === e.pointerId) endPress(e, true)
  }

  function onLostpointercapture(e: PointerEvent) {
    if (press?.dragging && press.id === e.pointerId && e.target === press.el) {
      pointers.delete(e.pointerId)
      endPress(e, true)
    }
  }

  function onClickCapture(e: MouseEvent) {
    if (!swallow) return
    swallow = false
    e.preventDefault()
    e.stopImmediatePropagation()
  }

  function onDragstart(e: DragEvent) {
    if (!press) return
    // The browser's own drag of the item, begun before the hold landed: a quick
    // drag is a move, not this gesture. Firefox sends it ahead of the move that
    // would have dropped the press.
    if (press.hold && !press.hold.landed && press.type === "mouse") return cancel()
    e.preventDefault()
  }

  function onContextmenu(e: Event) {
    if (press?.hold && !press.dragging) return
    if (holdTimer || held || dragging.value) e.preventDefault()
  }

  function onTouchmove(e: TouchEvent) {
    if (press?.hold?.landed && e.cancelable) e.preventDefault()
  }

  function onMenuClaim() {
    const p = press
    if (!p?.hold || p.dragging) return
    held = false
    letGo(p)
  }

  function cancel() {
    const p = press
    if (p) {
      pointers.delete(p.id)
      endPress(p.first, true)
    }
    if (pinching.value && pinchLast) endPinch(pinchLast.event, true)
    pointers.clear()
  }

  function dispose() {
    stopHold()
    if (press?.dragging) release()
    press = null
    pointers.clear()
    swallow = false
    unfollow()
    clickWindow?.removeEventListener("click", onWindowClick, true)
    clickWindow = null
  }

  return {
    dragging,
    pinching,
    cancel,
    dispose,
    handlers: { onPointerdown, onPointermove, onPointerup, onPointercancel, onLostpointercapture, onClickCapture, onDragstart, onContextmenu, onTouchmove, onMenuClaim },
  }
}

/** The engine bound to `target`: listeners follow the element and leave on unmount. */
export function useGesture(target: MaybeRefOrGetter<HTMLElement | null | undefined>, options: GestureOptions): Gesture {
  const gesture = createGesture(options)
  const h = gesture.handlers
  const bindings: [string, EventListener, AddEventListenerOptions?][] = [
    ["pointerdown", h.onPointerdown as EventListener],
    ["pointermove", h.onPointermove as EventListener],
    ["pointerup", h.onPointerup as EventListener],
    ["pointercancel", h.onPointercancel as EventListener],
    ["lostpointercapture", h.onLostpointercapture as EventListener],
    ["click", h.onClickCapture as EventListener, { capture: true }],
    ["dragstart", h.onDragstart as EventListener],
    ["contextmenu", h.onContextmenu as EventListener],
    ...(options.holdToDrag
      ? ([
          ["touchmove", h.onTouchmove as EventListener, { passive: false }],
          [MENU_CLAIM_EVENT, h.onMenuClaim as EventListener],
        ] as [string, EventListener, AddEventListenerOptions?][])
      : []),
  ]
  watch(
    () => toValue(target),
    (el, _, onCleanup) => {
      if (!el) return
      for (const [name, fn, opts] of bindings) el.addEventListener(name, fn, opts)
      onCleanup(() => {
        for (const [name, fn, opts] of bindings) el.removeEventListener(name, fn, opts)
        gesture.cancel()
      })
    },
    { immediate: true, flush: "post" },
  )
  onBeforeUnmount(gesture.dispose)
  return gesture
}

export interface Glide {
  stop: () => void
}

/**
 * Momentum after a fling: keep moving at `velocity` px/ms and bleed the speed
 * off exponentially (time constant `tau` ms), so letting go drifts to a stop.
 * Time-based, so it feels the same at 60 and 144 Hz. `step` gets the px to
 * move this frame and returns false to stop early (an edge was hit). Under
 * reduced motion nothing glides.
 */
export function glide(velocity: GesturePoint, step: (dx: number, dy: number) => boolean | void, { tau = 240, win = window }: { tau?: number; win?: Window } = {}): Glide {
  let v = { ...velocity }
  let frame = 0
  const stop = () => {
    if (frame) win.cancelAnimationFrame(frame)
    frame = 0
  }
  if (prefersReducedMotion(win) || Math.hypot(v.x, v.y) < 0.05) return { stop }
  let previous = win.performance.now()
  const tick = (now: number) => {
    const dt = Math.min(now - previous, 32)
    previous = now
    const friction = Math.exp(-dt / tau)
    v = { x: v.x * friction, y: v.y * friction }
    if (step(v.x * dt, v.y * dt) === false || Math.hypot(v.x, v.y) <= 0.015) {
      frame = 0
      return
    }
    frame = win.requestAnimationFrame(tick)
  }
  frame = win.requestAnimationFrame(tick)
  return { stop }
}
