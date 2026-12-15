import { computed, ref, type Ref } from "vue"
import { nodeWindow } from "../composables/useView"
import { pageToward, SCROLL_HIDE_DELAY_MS } from "./scrollbar"

/*
 * The behaviour of the kit's drawn scrollbar over a scroller the browser keeps
 * scrolling (the document for LpPageScrollbar, a menu or popover panel for
 * PanelScrollbar): the thumb's size and place, the fade in on scroll or hover
 * and out after a pause, a thumb that drags and a press beside it that pages.
 * The drawing is the caller's, with the classes from scrollbar.ts, so both
 * look exactly like LpScrollArea's bar.
 */

/* Shorter than this the thumb is hard to catch; reka's bar holds the same floor. */
export const MIN_THUMB_PX = 18

export interface OverlayBarSource {
  /** The element that scrolls. */
  scroller: () => HTMLElement | null
  /** Whether the scroll is held right now (a dialog locking the page): no drag, no paging. */
  locked?: () => boolean
}

export function useOverlayBar(barEl: Ref<HTMLElement | null>, source: OverlayBarSource) {
  const thumb = ref({ top: 0, height: 0 })
  const scrollable = ref(false)
  const scrolling = ref(false)
  const hovered = ref(false)
  const dragging = ref(false)
  // Unset until the bar first shows: a bar mounting "hidden" would play its fade-out.
  const shownOnce = ref(false)
  const state = computed(() => (scrolling.value || hovered.value || dragging.value ? "visible" : shownOnce.value ? "hidden" : undefined))

  let hideTimer: ReturnType<typeof setTimeout> | undefined
  let frame = 0
  let win: Window | undefined

  function measure() {
    frame = 0
    const view = source.scroller()
    const bar = barEl.value
    if (!view || !bar) return
    const range = view.scrollHeight - view.clientHeight
    scrollable.value = range > 1
    if (!scrollable.value) return
    const track = bar.clientHeight
    const height = Math.max(MIN_THUMB_PX, Math.round((track * view.clientHeight) / view.scrollHeight))
    thumb.value = { height, top: Math.round(((track - height) * view.scrollTop) / range) }
  }
  /* At most once a frame, and never in the middle of someone's render. */
  function measureSoon() {
    win ??= barEl.value ? nodeWindow(barEl.value) : undefined
    if (!frame && win) frame = win.requestAnimationFrame(measure)
  }
  /* From a resize observer: the sizes are already laid out, read them now. */
  function measureLaidOut() {
    if (frame && win) win.cancelAnimationFrame(frame)
    measure()
  }

  function onScroll() {
    measureSoon()
    scrolling.value = true
    shownOnce.value = true
    clearTimeout(hideTimer)
    hideTimer = setTimeout(() => (scrolling.value = false), SCROLL_HIDE_DELAY_MS)
  }
  function onEnter() {
    hovered.value = true
    shownOnce.value = true
  }
  function onLeave() {
    clearTimeout(hideTimer)
    hideTimer = setTimeout(() => {
      hovered.value = false
      scrolling.value = false
    }, SCROLL_HIDE_DELAY_MS)
  }

  function onTrackPointerDown(event: PointerEvent) {
    const view = source.scroller()
    const thumbEl = barEl.value?.querySelector<HTMLElement>("[data-lp-thumb]")
    if (!view || !thumbEl || event.button !== 0 || thumbEl.contains(event.target as Node) || source.locked?.()) return
    event.preventDefault()
    pageToward(view, "y", event.clientY < thumbEl.getBoundingClientRect().top)
  }

  function onThumbPointerDown(event: PointerEvent) {
    const view = source.scroller()
    const bar = barEl.value
    if (!view || !bar || event.button !== 0 || source.locked?.()) return
    // Not a text selection across the page, and the release is heard wherever it lands.
    event.preventDefault()
    const handle = event.currentTarget as HTMLElement
    handle.setPointerCapture(event.pointerId)
    dragging.value = true
    const startY = event.clientY
    const startTop = view.scrollTop
    const perPixel = (view.scrollHeight - view.clientHeight) / Math.max(1, bar.clientHeight - thumb.value.height)
    const move = (e: PointerEvent) => view.scrollTo({ top: startTop + (e.clientY - startY) * perPixel, behavior: "instant" })
    const stop = () => {
      dragging.value = false
      handle.removeEventListener("pointermove", move)
      handle.removeEventListener("pointerup", stop)
      handle.removeEventListener("pointercancel", stop)
      handle.removeEventListener("lostpointercapture", stop)
    }
    handle.addEventListener("pointermove", move)
    handle.addEventListener("pointerup", stop)
    handle.addEventListener("pointercancel", stop)
    handle.addEventListener("lostpointercapture", stop)
  }

  function stop() {
    clearTimeout(hideTimer)
    if (frame && win) win.cancelAnimationFrame(frame)
    frame = 0
  }

  return { thumb, scrollable, state, measure, measureSoon, measureLaidOut, onScroll, onEnter, onLeave, onTrackPointerDown, onThumbPointerDown, stop }
}

/*
 * Decided by the input, not by the browser's bar: desktop bars float over the
 * content too (GTK's overlay bars on Linux, Windows 11's setting), and there the
 * kit's bar is wanted beside the rest of the kit. A finger has no use for a thumb
 * to drag, so a touch screen keeps the browser's.
 */
export function finePointer(node: Node): boolean {
  return nodeWindow(node).matchMedia?.("(pointer: fine)").matches ?? false
}
