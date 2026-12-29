import { onBeforeUnmount, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from "vue"
import { prefersReducedMotion } from "./easing"
import { onFontsLoaded } from "./fontsLoaded"
import { momentumDistance, wheelPixels } from "./gesture"
import { isHTMLElement, nodeWindow } from "./realm"
import { scrollToElement } from "./scroll"
import { GESTURE_CLAIM_EVENT } from "./dragPress"
import { useGesture } from "./useGesture"

/*
 * A row that scrolls sideways, made reachable without a touch screen. A
 * hidden scrollbar leaves a mouse with no way to the items off to the right,
 * so:
 *
 * - The wheel scrolls the row while the row can still move that way. At
 *   either end it does nothing, and the page scrolls on as usual; a sideways
 *   wheel or touchpad is left to the browser. Notches ease on a frame loop of
 *   our own, so quick notches add up instead of restarting. On a snapping row
 *   the kit picks the snap point the notches add up to and eases there with
 *   snapping held off, as it does at the end of a drag.
 * - A mouse or pen drags the row. A press that stays within a few pixels is
 *   an ordinary click on the item under it; a drag past that swallows the
 *   click, and a release while moving coasts on. A press on an item that
 *   drags itself (`draggable="true"`, a row reordered by drag and drop) is
 *   left to that item, so a row can both scroll and reorder. An item that
 *   useDragDrop moves after a held press (`hold`) takes the press over when
 *   its drag starts (GESTURE_CLAIM_EVENT), and the row stops scrolling.
 * - The focused item is kept in view, scrolling the row and nothing else
 *   (scrollIntoView would move every scrollable ancestor too).
 * - Touch keeps the browser's own scrolling and scroll snap.
 * - What was last brought into view stays there when a web font arrives and
 *   widens the items, which resizes nothing that is observed. Not once the
 *   person has scrolled the row themselves.
 *
 * `atStart`/`atEnd`/`overflowing` drive the edge fades and the buttons.
 */

export interface ScrollStripOptions {
  /** Map a vertical wheel to sideways scrolling. Default true. */
  wheel?: MaybeRefOrGetter<boolean | undefined>
  /** Drag to scroll with a mouse or pen. Default true. */
  drag?: MaybeRefOrGetter<boolean | undefined>
  /** Room kept beside a focused item, so it clears the fade. Default 24. */
  focusMargin?: number
}

export interface ScrollStrip {
  overflowing: Ref<boolean>
  atStart: Ref<boolean>
  atEnd: Ref<boolean>
  dragging: Ref<boolean>
  /** Scroll most of a view's width toward the start (-1) or the end (1). */
  page: (direction: -1 | 1) => void
  /** Scroll by `px`, eased unless reduced motion asks otherwise. */
  scrollBy: (px: number) => void
  /** Bring `el` into view within the strip only (`center` puts it in the middle). */
  reveal: (el: Element | null | undefined, options?: { smooth?: boolean; block?: "nearest" | "center" }) => void
  /** Measure again (after content changed in a way nothing observed). */
  measure: () => void
}

const PAGE_SHARE = 0.8

export function useScrollStrip(target: MaybeRefOrGetter<HTMLElement | null | undefined>, options: ScrollStripOptions = {}): ScrollStrip {
  const overflowing = ref(false)
  const atStart = ref(true)
  const atEnd = ref(true)
  const el = () => {
    const box = toValue(target)
    return isHTMLElement(box) ? box : null
  }

  function measure() {
    const box = el()
    if (!box) return
    const max = box.scrollWidth - box.clientWidth
    const left = Math.abs(box.scrollLeft)
    overflowing.value = max > 1
    atStart.value = left <= 1
    atEnd.value = left >= max - 1
  }

  const maxScroll = (box: HTMLElement) => Math.max(0, box.scrollWidth - box.clientWidth)
  const snaps = (box: HTMLElement) => {
    const type = nodeWindow(box).getComputedStyle(box).scrollSnapType
    return !!type && type !== "none"
  }

  let frame = 0
  let goal: number | null = null
  let restoreBehavior: (() => void) | null = null
  let restoreSnap: (() => void) | null = null
  /* What `reveal` last brought into view, until the person scrolls. */
  let kept: { item: Element; block: "nearest" | "center" } | null = null
  const letGo = () => (kept = null)

  /* Where a snapping row can come to rest: each snapping item's place, within the row's reach. */
  function snapStops(box: HTMLElement): number[] {
    const win = nodeWindow(box)
    const frameBox = box.getBoundingClientRect()
    const style = win.getComputedStyle(box)
    const padStart = Number.parseFloat(style.scrollPaddingLeft) || 0
    const padEnd = Number.parseFloat(style.scrollPaddingRight) || 0
    const max = maxScroll(box)
    const stops = new Set<number>([0, max])
    for (const item of Array.from(box.children)) {
      const align = win.getComputedStyle(item).scrollSnapAlign.split(" ").pop()
      if (!align || align === "none") continue
      const rect = item.getBoundingClientRect()
      const left = rect.left - frameBox.left + box.scrollLeft
      const at = align === "center" ? left + rect.width / 2 - box.clientWidth / 2 : align === "end" ? left + rect.width - box.clientWidth + padEnd : left - padStart
      stops.add(Math.round(Math.max(0, Math.min(max, at))))
    }
    return [...stops].sort((a, b) => a - b)
  }

  /* The stop a scroll of `px` from `from` lands on: the nearest to where it would go, at least one stop on. */
  function snapFor(box: HTMLElement, from: number, px: number): number {
    const target = from + px
    const ahead = snapStops(box).filter((stop) => (px > 0 ? stop > from + 1 : stop < from - 1))
    if (!ahead.length) return px > 0 ? maxScroll(box) : 0
    return ahead.reduce((best, stop) => (Math.abs(stop - target) < Math.abs(best - target) ? stop : best))
  }

  /* Snapping held off while the row eases to a stop of our choosing, else the browser snaps every frame. */
  function holdSnap(box: HTMLElement) {
    if (restoreSnap) return
    const type = box.style.scrollSnapType
    box.style.scrollSnapType = "none"
    restoreSnap = () => (box.style.scrollSnapType = type)
  }

  function stopEase() {
    const box = el()
    if (frame && box) nodeWindow(box).cancelAnimationFrame(frame)
    frame = 0
    goal = null
    restoreBehavior?.()
    restoreBehavior = null
    restoreSnap?.()
    restoreSnap = null
  }

  function easeTo(box: HTMLElement, to: number) {
    const win = nodeWindow(box)
    goal = Math.max(0, Math.min(maxScroll(box), to))
    if (prefersReducedMotion(win)) {
      box.scrollLeft = goal
      goal = null
      restoreSnap?.()
      restoreSnap = null
      return
    }
    if (frame) return
    let previous = win.performance.now()
    let position = box.scrollLeft
    const behavior = box.style.scrollBehavior
    box.style.scrollBehavior = "auto"
    restoreBehavior = () => (box.style.scrollBehavior = behavior)
    const done = () => {
      frame = 0
      goal = null
      restoreBehavior?.()
      restoreBehavior = null
      restoreSnap?.()
      restoreSnap = null
    }
    const tick = (now: number) => {
      if (goal === null) {
        done()
        return
      }
      const dt = Math.min(now - previous, 32)
      previous = now
      position += (goal - position) * (1 - Math.exp(-dt / 70))
      if (Math.abs(goal - position) < 0.5) position = goal
      box.scrollLeft = position
      if (position === goal) {
        done()
        return
      }
      frame = win.requestAnimationFrame(tick)
    }
    frame = win.requestAnimationFrame(tick)
  }

  function scrollBy(px: number) {
    const box = el()
    if (!box) return
    letGo()
    const from = goal ?? box.scrollLeft
    if (snaps(box) || restoreSnap) {
      const stop = snapFor(box, from, px)
      holdSnap(box)
      easeTo(box, stop)
      return
    }
    easeTo(box, from + px)
  }

  function page(direction: -1 | 1) {
    const box = el()
    if (box) scrollBy(direction * box.clientWidth * PAGE_SHARE)
  }

  function reveal(item: Element | null | undefined, { smooth = true, block = "nearest" }: { smooth?: boolean; block?: "nearest" | "center" } = {}) {
    const box = el()
    if (!box || !item || !box.contains(item)) return
    stopEase()
    kept = { item, block }
    const behavior = smooth && !prefersReducedMotion(nodeWindow(box)) ? "smooth" : "auto"
    scrollToElement(item, { axis: "x", container: box, margin: options.focusMargin ?? 24, behavior, block })
  }

  function onWheel(e: WheelEvent) {
    const box = el()
    if (!box || toValue(options.wheel) === false || e.ctrlKey || e.defaultPrevented) return
    if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) {
      letGo()
      // WebKit does not scroll a row that lets the pointer through to what is under its padding.
      if (nodeWindow(box).getComputedStyle(box).pointerEvents !== "none") return
      const before = box.scrollLeft
      stopEase()
      box.scrollLeft += wheelPixels(e.deltaX, e.deltaMode, box.clientWidth)
      if (box.scrollLeft !== before) e.preventDefault()
      return
    }
    const max = maxScroll(box)
    if (max <= 1) return
    const px = wheelPixels(e.shiftKey ? e.deltaX || e.deltaY : e.deltaY, e.deltaMode, box.clientWidth)
    const from = goal ?? box.scrollLeft
    if ((px > 0 && from >= max - 1) || (px < 0 && from <= 1)) return
    e.preventDefault()
    const notch = e.deltaMode !== 0 || Math.abs(px) >= 50
    if (notch) scrollBy(px)
    else {
      letGo()
      stopEase()
      box.scrollLeft += px
    }
  }

  function onFocusin(e: FocusEvent) {
    const item = e.target
    // The row itself taking focus (back from its menu) has nothing to bring into view.
    if (!isHTMLElement(item) || item === el() || gesture.dragging.value) return
    try {
      if (!item.matches(":focus-visible")) return
    } catch {}
    reveal(item)
  }

  const gesture = useGesture(el, {
    pointerTypes: ["mouse", "pen"],
    ignore: '[draggable="true"]',
    enabled: () => toValue(options.drag) !== false && overflowing.value,
    onDragStart() {
      const box = el()
      if (!box) return
      stopEase()
      if (snaps(box)) holdSnap(box)
      box.style.scrollBehavior = "auto"
    },
    onDrag({ delta }) {
      const box = el()
      if (box) box.scrollLeft -= delta.x
    },
    onDragEnd({ velocity, cancelled }) {
      const box = el()
      if (!box) return
      box.style.scrollBehavior = ""
      const travel = cancelled ? 0 : -momentumDistance(velocity.x)
      if (restoreSnap) {
        const target = box.scrollLeft + travel
        easeTo(box, snapStops(box).reduce((best, stop) => (Math.abs(stop - target) < Math.abs(best - target) ? stop : best)))
        return
      }
      if (Math.abs(travel) > 4) easeTo(box, box.scrollLeft + travel)
    },
  })

  watch(
    () => el(),
    (box, _, onCleanup) => {
      if (!box) return
      const win = nodeWindow(box)
      // The items can grow after the fonts said they were done, so their width is watched as well.
      let content = box.scrollWidth
      const resize = new win.ResizeObserver(() => {
        measure()
        if (box.scrollWidth === content) return
        content = box.scrollWidth
        if (kept) keep()
      })
      const observeAll = () => {
        resize.disconnect()
        resize.observe(box)
        for (const child of Array.from(box.children)) resize.observe(child)
      }
      const mutations = new win.MutationObserver(() => {
        observeAll()
        measure()
      })
      observeAll()
      mutations.observe(box, { childList: true })
      let waiting = 0
      const keep = () => {
        win.cancelAnimationFrame(waiting)
        // A frame later: the row's owner may set widths of its own from the new font first.
        waiting = win.requestAnimationFrame(() => {
          measure()
          if (kept) reveal(kept.item, { smooth: false, block: kept.block })
        })
      }
      const stopFonts = onFontsLoaded(win, keep)
      box.addEventListener("scroll", measure, { passive: true })
      box.addEventListener("pointerdown", letGo, { passive: true })
      box.addEventListener("pointerenter", measure)
      box.addEventListener("transitionend", measure)
      box.addEventListener("animationend", measure)
      box.addEventListener("wheel", onWheel, { passive: false })
      box.addEventListener("focusin", onFocusin)
      box.addEventListener(GESTURE_CLAIM_EVENT, gesture.cancel)
      measure()
      onCleanup(() => {
        resize.disconnect()
        mutations.disconnect()
        win.cancelAnimationFrame(waiting)
        stopFonts()
        box.removeEventListener("scroll", measure)
        box.removeEventListener("pointerdown", letGo)
        box.removeEventListener("pointerenter", measure)
        box.removeEventListener("transitionend", measure)
        box.removeEventListener("animationend", measure)
        box.removeEventListener("wheel", onWheel)
        box.removeEventListener("focusin", onFocusin)
        box.removeEventListener(GESTURE_CLAIM_EVENT, gesture.cancel)
        stopEase()
      })
    },
    { immediate: true, flush: "post" },
  )
  onBeforeUnmount(stopEase)

  return { overflowing, atStart, atEnd, dragging: gesture.dragging, page, scrollBy, reveal, measure }
}
