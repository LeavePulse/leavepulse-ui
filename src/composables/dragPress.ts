import { onBeforeUnmount, type Ref } from "vue"
import { scrollParent } from "./scroll"
import { nodeWindow } from "./useView"

/*
 * What the gestures that move or paint items share beside the engine itself
 * (useGesture): the events by which a press is handed over, and scrolling a
 * box while the pointer rests near its edge.
 *
 * When a press becomes a gesture, the element pressed dispatches
 * GESTURE_CLAIM_EVENT (bubbling): a gesture of its own an ancestor runs on the
 * same press, such as a strip dragged sideways to scroll it, drops it and
 * leaves the pointer to this one. It goes from the pressed element rather
 * than the owner's root, since the strip may sit inside the root as well as
 * around it.
 */

/** Dispatched (bubbling) from the pressed element when its press becomes the gesture. */
export const GESTURE_CLAIM_EVENT = "lp-gesture-claim"
/** Dispatched (bubbling) by a context menu that opened on a press: a drag armed by the same press stands down. */
export const MENU_CLAIM_EVENT = "lp-menu-claim"

const EDGE_PX = 44
const SCROLL_STEP = 14

export interface EdgeScroll {
  /** The gesture started at this point: find the boxes that scroll and start watching the edges. */
  start: (x: number, y: number) => void
  /** Where the pointer is now. */
  at: (x: number, y: number) => void
  stop: () => void
}

/**
 * Near the edge of the box that scrolls around `root` (or the window), that
 * box scrolls on its own while a gesture lasts, along either axis, and
 * `moved` hears the pointer again since what is under it changed.
 */
export function useEdgeScroll(root: Ref<HTMLElement | null>, moved: (x: number, y: number) => void): EdgeScroll {
  let scroller: HTMLElement | null = null
  let scrollerX: HTMLElement | null = null
  let x = 0
  let y = 0
  let frame = 0
  let on = false
  const hostWindow = (): Window => (root.value ? nodeWindow(root.value) : window)

  function tick() {
    frame = 0
    if (!on) return
    const box = scroller?.getBoundingClientRect() ?? { top: 0, bottom: hostWindow().innerHeight }
    const delta = y > box.bottom - EDGE_PX ? SCROLL_STEP : y < box.top + EDGE_PX ? -SCROLL_STEP : 0
    if (delta) {
      if (scroller) scroller.scrollTop += delta
      else hostWindow().scrollBy(0, delta)
    }
    let deltaX = 0
    if (scrollerX) {
      const row = scrollerX.getBoundingClientRect()
      deltaX = x > row.right - EDGE_PX ? SCROLL_STEP : x < row.left + EDGE_PX ? -SCROLL_STEP : 0
      if (deltaX) scrollerX.scrollLeft += deltaX
    }
    if (delta || deltaX) moved(x, y)
    frame = requestAnimationFrame(tick)
  }

  function stop() {
    on = false
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  }
  onBeforeUnmount(stop)
  return {
    start(px, py) {
      x = px
      y = py
      on = true
      scroller = scrollParent(root.value)
      scrollerX = scrollParent(root.value, { axis: "x", self: true })
      if (!frame) frame = requestAnimationFrame(tick)
    },
    at(px, py) {
      x = px
      y = py
    },
    stop,
  }
}
