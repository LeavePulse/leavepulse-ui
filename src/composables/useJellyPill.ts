import { computed, onScopeDispose, ref, watch, type ComputedRef, type Ref } from "vue"
import { prefersReducedMotion } from "./easing"
import { isHTMLElement, nodeWindow } from "./realm"
import { useLook } from "../looks/look"
import { useSpring } from "./useSpring"

/*
 * The "jelly" selection pill: one marker for a whole bar of items (LpSegmented,
 * LpTabs, LpBottomNav), whose two edges ride two springs instead of the box
 * flying as one. When the selection moves, the edge on the side it is heading
 * leaves first and the other follows a beat later, so mid-move the pill
 * stretches over both the old item and the new one; then both land with a
 * small wobble. The opposite of the "slide" pill (a motion-v layoutId box,
 * see usePillTransition), which keeps its size the whole way.
 *
 *   const pill = useJellyPill({ container: () => bar.value, key: () => hovered ?? selected })
 *   <span v-if="pill.shown.value" :style="pill.style.value"><span class="absolute inset-0 …" /></span>
 *
 * Items carry `data-pill-key="<value>"`; the pill covers the one whose key
 * matches, measured against `container` (which must be positioned: `relative`).
 * Positions are physical (`left`), so a right-to-left bar works unchanged:
 * whichever way the pill travels, its front edge leads. The pill follows the
 * item when anything resizes (a label opening, the window), on the same
 * springs. Under reduced motion it lands at once, with no lag. The wobble is
 * the spring look's (Look.motion "spring"); the default motion stretches and
 * lands without it, a stepped look lands at once. Neither edge ever passes the
 * ends of the bar: an overshoot there is pressed flat against them.
 *
 * Numbers: bounce 50 (damping ratio 0.41, see `springOf`), trailing edge 110ms
 * behind — just past the front edge's first arrival, so the stretch spans the
 * whole of both items before the back edge lets go.
 */
export type PillMode = "slide" | "jelly"

/** A component's pill mode: its own prop, else the look's (`Look.pill`), else "slide". */
export function usePillMode(own: () => PillMode | undefined): ComputedRef<PillMode> {
  const look = useLook()
  return computed(() => own() ?? look.value.pill ?? "slide")
}

export interface JellyPillOptions {
  /** The positioned element the pill is placed in; the items are inside it. */
  container: () => HTMLElement | null | undefined
  /** The `data-pill-key` of the item the pill covers; null hides it. */
  key: () => string | null | undefined
  /** Off: nothing is measured or observed (the component draws its slide pill). */
  enabled?: () => boolean
  /** 0..100, as `useSpring`. Default 50. */
  bounce?: number
  /** How far the trailing edge starts behind the leading one, ms. Default 110. */
  lag?: number
}

export interface JellyPill {
  /** Whether there is an item to cover. */
  shown: Ref<boolean>
  /** The pill box's absolute position, in px from the container's padding edge. */
  style: ComputedRef<Record<string, string>>
}

/** An element's box relative to an ancestor, from offsets (transforms such as a press scale do not distort it). */
function boxIn(el: HTMLElement, container: HTMLElement): { l: number; r: number; t: number; h: number } {
  let x = 0
  let y = 0
  let node: Element | null = el
  while (node && node !== container && isHTMLElement(node)) {
    x += node.offsetLeft
    y += node.offsetTop
    node = node.offsetParent
  }
  if (node !== container) {
    // The container is not the items' offset parent (not positioned): measure from the layout boxes.
    const a = el.getBoundingClientRect()
    const b = container.getBoundingClientRect()
    x = a.left - b.left - container.clientLeft
    y = a.top - b.top - container.clientTop
  }
  return { l: x, r: x + el.offsetWidth, t: y, h: el.offsetHeight }
}

export function useJellyPill(options: JellyPillOptions): JellyPill {
  const bounce = options.bounce ?? 50
  const lag = options.lag ?? 110
  const enabled = options.enabled ?? (() => true)
  const view = () => {
    const el = options.container()
    return el ? nodeWindow(el) : undefined
  }

  /*
   * The wobble belongs to the spring look. Under the default motion the pill
   * still stretches over both items but lands without ringing (bounce 0); a
   * stepped look moves in steps, so a spring has no place there and the pill
   * lands at once.
   */
  const look = useLook()
  const motion = () => look.value.motion
  const feel = () => ({ bounce: motion() === "spring" ? bounce : 0 })
  const left = useSpring(0, feel, view)
  const right = useSpring(0, feel, view)
  /* The track the pill rides: from the first item's start to the last one's end. It never leaves it. */
  let track = { l: -Infinity, r: Infinity }
  const top = ref(0)
  const height = ref(0)
  const width = ref(0)
  const shown = ref(false)
  let leadIsRight = true
  let trailing: ReturnType<typeof setTimeout> | undefined
  let goal = { l: 0, r: 0 }

  function target(): HTMLElement | null {
    const container = options.container()
    const key = options.key()
    if (!container || key == null) return null
    for (const el of container.querySelectorAll("[data-pill-key]")) {
      if (el.getAttribute("data-pill-key") === key && isHTMLElement(el)) return el
    }
    return null
  }

  function clearTrailing() {
    if (trailing !== undefined) clearTimeout(trailing)
    trailing = undefined
  }

  function jump() {
    clearTrailing()
    left.set(goal.l)
    right.set(goal.r)
  }

  /** Measure the item; `move` when the key changed (the edges split), else just follow it. */
  function place(move: boolean) {
    const container = options.container()
    const el = enabled() ? target() : null
    if (!container || !el) {
      shown.value = false
      clearTrailing()
      return
    }
    const box = boxIn(el, container)
    let l = Infinity
    let r = -Infinity
    for (const item of container.querySelectorAll("[data-pill-key]")) {
      if (!isHTMLElement(item)) continue
      const b = boxIn(item, container)
      l = Math.min(l, b.l)
      r = Math.max(r, b.r)
    }
    track = { l, r }
    top.value = box.t
    height.value = box.h
    width.value = box.r - box.l
    const from = goal
    goal = { l: box.l, r: box.r }
    const win = view()
    if (!shown.value || !win || prefersReducedMotion(win) || motion() === "stepped") {
      shown.value = true
      return jump()
    }
    const lead = () => (leadIsRight ? right : left)
    const trail = () => (leadIsRight ? left : right)
    const ends = () => (leadIsRight ? [goal.r, goal.l] : [goal.l, goal.r])
    if (move) {
      const delta = goal.l + goal.r - (from.l + from.r)
      if (delta === 0) return
      leadIsRight = delta > 0
      void lead().to(ends()[0]!)
      clearTrailing()
      trailing = setTimeout(() => {
        trailing = undefined
        void trail().to(ends()[1]!)
      }, lag)
      return
    }
    // A resize: both edges chase the item, except one still waiting its turn.
    void lead().to(ends()[0]!)
    if (trailing === undefined) void trail().to(ends()[1]!)
  }

  // Everything that can move an item without its key changing: the bar, and
  // each item (a label opening beside the selected one resizes its neighbours).
  // Items that arrive or leave later are picked up by watching the bar's children.
  let observer: ResizeObserver | undefined
  let children: MutationObserver | undefined
  function disconnect() {
    observer?.disconnect()
    children?.disconnect()
    observer = children = undefined
  }
  function observe() {
    disconnect()
    const container = options.container()
    if (!container || !enabled()) return
    const win = nodeWindow(container)
    if (typeof win.ResizeObserver !== "undefined") {
      observer = new win.ResizeObserver(() => place(false))
      observer.observe(container)
      for (const el of container.querySelectorAll("[data-pill-key]")) observer.observe(el)
    }
    if (typeof win.MutationObserver !== "undefined") {
      children = new win.MutationObserver(() => {
        observe()
        place(false)
      })
      children.observe(container, { childList: true })
    }
  }

  watch(
    () => [options.container(), enabled()] as const,
    () => {
      observe()
      place(false)
    },
    { flush: "post", immediate: true },
  )
  watch(options.key, () => {
    observe()
    place(true)
  }, { flush: "post" })

  onScopeDispose(() => {
    clearTrailing()
    disconnect()
  })

  const style = computed(() => {
    // An edge that overshoots past the end of the bar is pressed flat against
    // it, as jelly against a wall, rather than poking out of the bar.
    let l = Math.max(track.l, left.value.value)
    let r = Math.min(track.r, right.value.value)
    // The wobble may pinch the pill when the back edge overshoots into the
    // front one; it never gets narrower than half the item it lands on.
    const min = width.value / 2
    if (r - l < min) {
      const mid = (l + r) / 2
      l = mid - min / 2
      r = mid + min / 2
      if (l < track.l) [l, r] = [track.l, track.l + min]
      if (r > track.r) [l, r] = [track.r - min, track.r]
    }
    return {
      left: `${l}px`,
      top: `${top.value}px`,
      width: `${r - l}px`,
      height: `${height.value}px`,
    }
  })

  return { shown, style }
}
