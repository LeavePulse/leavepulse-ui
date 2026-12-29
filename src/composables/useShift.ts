import { paced } from "./motionLevel"
import { isElement, nodeWindow } from "./useView"
import { nextTick, onBeforeUnmount, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from "vue"
import { prefersReducedMotion } from "./easing"

/*
 * "Let this box shift its neighbours smoothly instead of jolting them."
 *
 * A box sized by what's inside it resizes in a single frame: a button appears
 * in a toolbar, a translation swaps a short word for a long one, a placeholder
 * is replaced by the loaded thing — and the layout snaps. Every neighbour it
 * pushes snaps with it.
 *
 * The easing is applied to the BOX, but the point of it is the neighbours. A
 * header of fixed height never resizes, yet the controls inside it jump the
 * moment one of them changes width; giving that one box its width back
 * gradually is what turns the jump into a glide. So this is named for what the
 * user sees — things shifting — not for the measurement that achieves it.
 *
 * CSS alone cannot smooth this. `width`/`height: auto` are not interpolable,
 * and the keyword-interpolation escape hatches (`interpolate-size`,
 * `calc-size()`) are Chromium-only, so they'd do nothing in the WebKitGTK
 * launcher. Measuring the natural size and pinning it in pixels is what works
 * on every engine.
 *
 * This was first solved inside LpModal, whose panel grows as its body arrives.
 * The mechanism is the same wherever content drives size, so it lives here and
 * LpModal consumes it — see also LpShift, the wrapper form.
 */

export type ShiftAxis = "height" | "width" | "both"

export interface UseShiftOptions {
  /** Which dimension is content-derived. Default `"height"`. */
  axis?: MaybeRefOrGetter<ShiftAxis | undefined>
  /** Tween length. By default it follows the way to go: the kit's 160ms for a small change, up to 360ms for a big one. */
  duration?: MaybeRefOrGetter<number | undefined>
  /**
   * Gate: while falsy the element is left entirely alone — no observers, no
   * pinning. Use it for a box that only exists while something is open, so a
   * remounted element starts measuring from scratch rather than easing in from
   * a size it held in a previous life. Default: always active.
   */
  enabled?: MaybeRefOrGetter<unknown>
}

export interface UseShift {
  /** Attach to the element whose content-derived size should ease. */
  el: Ref<HTMLElement | null>
  /**
   * True while a tween owns the size. Bind the transition utilities off this,
   * so the element is only transition-enabled once it has a size to ease FROM
   * (otherwise the very first pin animates in from zero).
   */
  tweening: Ref<boolean>
  /**
   * True while the element is still catching up to its new size. During the
   * tween the box is briefly smaller than the content it already holds, so any
   * scroll region inside it would raise a bar for an overflow that resolves
   * itself as the tween lands — hide the bar (not the scrolling) on this.
   */
  resizing: Ref<boolean>
  /** Re-measure and ease to the current natural size. Rarely needed by hand. */
  retune: () => void
}

interface FirstRead {
  read: () => void
  write: () => void
}
const firstReads = new Map<Window, Set<FirstRead>>()

/*
 * Runs in the next frame, every read of every box mounted meanwhile before any
 * write: one layout for all of them, however many there are.
 */
function firstRead(win: Window, pass: FirstRead): () => void {
  let queue = firstReads.get(win)
  if (!queue) {
    const batch = new Set<FirstRead>()
    queue = batch
    firstReads.set(win, batch)
    win.requestAnimationFrame(() => {
      firstReads.delete(win)
      for (const p of batch) p.read()
      for (const p of batch) p.write()
    })
  }
  queue.add(pass)
  const batch = queue
  return () => batch.delete(pass)
}

/*
 * What is scrolled away from its start in each document, the page first of
 * all. Kept from scroll events so that a box can tell at no cost whether it
 * has anything to hold (reading `scrollTop` would lay the page out).
 */
const scrolledIn = new WeakMap<Document, Set<Element>>()

function trackScrolled(doc: Document): Set<Element> {
  let set = scrolledIn.get(doc)
  if (set) return set
  const nodes = (set = new Set<Element>())
  scrolledIn.set(doc, nodes)
  if (doc.scrollingElement?.scrollTop) nodes.add(doc.scrollingElement)
  doc.addEventListener("scroll", (event) => {
    const node = isElement(event.target) ? event.target : doc.scrollingElement
    if (!node) return
    if (node.scrollTop) nodes.add(node)
    else nodes.delete(node)
  }, { capture: true, passive: true })
  return nodes
}

function scrolledAround(node: Element): Element[] {
  const nodes = trackScrolled(node.ownerDocument)
  for (const up of nodes) if (!up.isConnected) nodes.delete(up)
  return [...nodes].filter((up) => up !== node && up.contains(node))
}

/** Kept in step with the `duration-fast` token the transition utilities use. */
const TWEEN_MS = 160
/** A longer way takes longer, up to this: 400px crossed in 160ms reads as a jump, not a move. */
const LONGEST_MS = 360
/** Up to this far the token's own time and curve are right. */
const SHORT_WAY = 64
const LONG_CURVE = "cubic-bezier(0.4, 0, 0.15, 1)"

export function shiftTime(distance: number): number {
  return Math.round(Math.min(LONGEST_MS, TWEEN_MS + Math.max(0, distance - SHORT_WAY) * 0.55))
}

/*
 * How long after a tween starts a second observer call still counts as the same
 * move rather than a new one. Both observers report one swap within a frame or
 * two; anything later is content that is still changing size and has to be
 * followed. Two frames at 60Hz, with room to spare for a slow one.
 */
const RETARGET_AFTER_MS = 40
/** Size differences this small are rounding, not movement (see `retune`). */
const SUBPIXEL = 1

export function useShift(
  options: UseShiftOptions = {},
): UseShift {
  const el = ref<HTMLElement | null>(null)
  const tweening = ref(false)
  const resizing = ref(false)

  let ro: ResizeObserver | undefined
  let mo: MutationObserver | undefined
  let cancelFirstRead: (() => void) | undefined
  let settleTimer: ReturnType<typeof setTimeout> | undefined
  /** Where the box last settled, so a retune has a size to ease FROM. */
  let lastHeight = 0
  let lastWidth = 0
  /**
   * Whether the last measurement was of a box actually laid out. An empty box
   * in the flow measures 0 and is a real size to grow from (a bar or message
   * appearing in it); a box under `display: none` also measures 0 but has no
   * layout yet, and growing from that would animate content in from nothing.
   */
  let laidOut = false
  /** True while a tween owns the size, so observers don't cancel it midway. */
  let inFlight = false
  /** Set while an emptied box holds its size for the content that is on its way. */
  let emptyTimer: ReturnType<typeof setTimeout> | undefined
  let waited = false
  /** When the in-flight tween started, to tell a duplicate from a follow-up. */
  let tweenStart = 0
  /** The move in flight, both ends, so a retune that finds the same end can carry it on. */
  let move: { fromHeight: number; fromWidth: number; toHeight: number; toWidth: number; movesHeight: boolean; movesWidth: boolean } | undefined
  /**
   * Scrolling lists inside the box, found through their scroll events.
   * Measuring lifts the height cap, and for that one reflow a scrolling list
   * inside (a picker, a span tree) is as tall as its content: it no longer
   * overflows, the browser clamps its scrollTop to 0, and putting the cap back
   * does not bring the position back. Every click that changed the content —
   * ticking an item, picking a span — threw the list back to the top.
   *
   * The position to put back is read live just before measuring, and only a
   * list the measurement actually moved is touched, with an instant write. An
   * earlier version replayed the last scroll event's figure through
   * `scrollTop` on every retune. Inside a `scroll-smooth` area that write is
   * itself animated, its in-between frames were recorded as new positions,
   * and any mutation while the user scrolled — a row re-rendering on hover —
   * replayed a stale one: a long dialog crept back to the top and could not
   * be scrolled at all.
   */
  const scrolled = new Set<Element>()
  const rememberScroll = (event: Event) => {
    const target = event.target
    if (isElement(target)) scrolled.add(target)
  }
  function readScroll(): Map<Element, number> {
    const tops = new Map<Element, number>()
    for (const node of scrolled) {
      if (!node.isConnected) scrolled.delete(node)
      else tops.set(node, node.scrollTop)
    }
    return tops
  }
  function restoreScroll(tops: Map<Element, number>) {
    for (const [node, top] of tops) {
      if (node.isConnected && node.scrollTop !== top) {
        node.scrollTo({ top, behavior: "instant" })
      }
    }
  }

  const axisOf = () => toValue(options.axis) ?? "height"
  const wantsHeight = () => axisOf() !== "width"
  const wantsWidth = () => axisOf() !== "height"

  /* The content reaches past the size the tween is heading for. */
  function outgrown(node: HTMLElement): boolean {
    const box = node.getBoundingClientRect()
    return Array.from(node.children).some((child) => {
      const r = child.getBoundingClientRect()
      return (wantsHeight() && r.bottom - box.top > lastHeight + SUBPIXEL) || (wantsWidth() && r.width > lastWidth + SUBPIXEL)
    })
  }

  function sizeTransitions(node: HTMLElement): CSSTransition[] {
    if (typeof node.getAnimations !== "function") return []
    return node.getAnimations().filter((a): a is CSSTransition => {
      const property = (a as CSSTransition).transitionProperty
      return property === "height" || property === "width"
    })
  }

  /** Writes the old size, lays out, writes the new one: a transition needs both ends. */
  function pin(node: HTMLElement, m: NonNullable<typeof move>) {
    if (m.movesHeight) node.style.height = `${m.fromHeight}px`
    if (m.movesWidth) node.style.width = `${m.fromWidth}px`
    void node.offsetHeight
    if (m.movesHeight) node.style.height = `${m.toHeight}px`
    if (m.movesWidth) node.style.width = `${m.toWidth}px`
  }

  /*
   * The size is driven imperatively rather than through a style binding. By the
   * time replacement content is in the DOM the box has already reflowed to its
   * new size, so a bound value would only ever be written once, with no earlier
   * size for the transition to start from. Writing the OLD size, forcing a
   * reflow, then writing the new one gives the transition both ends.
   */
  function retune() {
    const node = el.value
    if (!node) return

    /*
     * A tween already owns the size. Where it came from decides what to do:
     *
     * - One swap wakes both observers — the mutation as content lands, the
     *   resize as it reflows — and the second call arrives within a frame or
     *   two of the first, describing the same move. Re-running it would clear
     *   the pin the first one wrote, so it is dropped.
     * - Content that animates its OWN height keeps reporting new sizes for as
     *   long as it runs. A collapsible body opening inside a dialog fires the
     *   observer every frame for 260ms, and dropping all of those pinned the
     *   panel at the size the body happened to have one frame in — measured,
     *   212px held for 170ms and then 135px arriving in a single frame, which
     *   is the "modal snaps open" report. Those retunes must RETARGET the
     *   tween instead: start from where the box is painted right now and ease
     *   on to the new figure.
     */
    let played: number | undefined
    if (inFlight) {
      // Content past the size being eased to is new, however soon it came: a
      // section that drew itself a frame after it was mounted was dropped here,
      // and the box went on to the size it had without it.
      if (performance.now() - tweenStart < RETARGET_AFTER_MS && !outgrown(node)) return
      const time = sizeTransitions(node)[0]?.currentTime
      if (typeof time === "number") played = time
      const live = node.getBoundingClientRect()
      lastHeight = Math.round(live.height)
      lastWidth = Math.round(live.width)
    }

    // Remembered, not measured: by the time either observer fires the box has
    // already reflowed, so the element can only report where it is going.
    const fromHeight = lastHeight
    const fromWidth = lastWidth
    /*
     * What the box is scrolled inside of. New content shorter than the old one
     * shortens the page as soon as anything lays it out, and the browser
     * clamps the scroll position: the page jumped to its new end, or its top,
     * while the box was only starting to ease. So the box is held at its old
     * size while the positions are read, and they are put back once it is
     * pinned; the page then follows the easing edge.
     */
    const around = scrolledAround(node)
    if (around.length && !inFlight) {
      if (wantsHeight() && fromHeight) node.style.height = `${fromHeight}px`
      if (wantsWidth() && fromWidth) node.style.width = `${fromWidth}px`
    }
    const tops = readScroll()
    for (const up of around) tops.set(up, up.scrollTop)

    // Measured where the box will settle: free of the pinned size, but with
    // its `max-*` in place. The target used to be read with the cap lifted
    // while the settled size was read with it, so a box whose content is
    // wider than its cap never matched its own target: every render started
    // another tween and it never came to rest (a breadcrumb trail too wide for
    // its bar re-animated some sixty times a second).
    if (wantsHeight()) node.style.height = ""
    if (wantsWidth()) node.style.width = ""
    const toHeight = wantsHeight() ? node.offsetHeight : 0
    const toWidth = wantsWidth() ? node.offsetWidth : 0
    /*
     * A box whose new content is mounted but has no height yet (it draws
     * itself in the next frame, or once its data is read) keeps its size for a
     * moment instead of folding to nothing and taking the page along.
     */
    clearTimeout(emptyTimer)
    if (wantsHeight() && !inFlight && !waited && fromHeight > SUBPIXEL && toHeight <= SUBPIXEL && node.childElementCount && node.getClientRects().length) {
      node.style.height = `${fromHeight}px`
      restoreScroll(tops)
      emptyTimer = setTimeout(() => {
        waited = true
        retune()
        waited = false
      }, RETARGET_AFTER_MS)
      return
    }
    /*
     * The end has not moved, so this is still the same move: a body that fills
     * its panel is resized by the tween itself and reports every frame of it.
     * Starting over each time begins the curve's slow start again, and the box
     * crept two pixels a frame without arriving. Measuring has dropped the
     * transition, so it is put back with both its ends and taken to the moment
     * it had reached.
     */
    if (inFlight && move && played !== undefined && Math.abs(toHeight - move.toHeight) <= SUBPIXEL && Math.abs(toWidth - move.toWidth) <= SUBPIXEL) {
      pin(node, move)
      for (const transition of sizeTransitions(node)) transition.currentTime = played
      restoreScroll(tops)
      lastHeight = move.toHeight
      lastWidth = move.toWidth
      return
    }
    restoreScroll(tops)
    lastHeight = toHeight
    lastWidth = toWidth
    const wasLaidOut = laidOut
    laidOut = node.getClientRects().length > 0

    // Nothing moved on either axis, so there is nothing to ease — and leaving
    // the size unset keeps the box free to size itself.
    //
    // Only the FROM size has to be non-zero. A target of zero is a real
    // collapse — the last message cleared, the list emptied — and is exactly
    // the case worth easing; an earlier guard against `to === 0` silently
    // dropped it, so content vanishing still snapped. A zero FROM is the
    // different thing it was meant to catch: the box was not in the layout yet,
    // so there is no size to ease out of.
    //
    // A difference of a pixel or less is not a move. Sizes are read rounded
    // while layout keeps fractions (text scaled by 1.25, a zoomed page), so a
    // box whose natural height is 100.4px reads 100 once and 101 the next time;
    // with a strict comparison each settle started another tween and the box
    // never came to rest (about a thousand 160ms tweens a minute, a core at
    // 97% in WebKit). Nothing that small is worth easing.
    const movesHeight =
      wantsHeight() && (fromHeight !== 0 || wasLaidOut) && Math.abs(toHeight - fromHeight) > SUBPIXEL
    const movesWidth = wantsWidth() && (fromWidth !== 0 || wasLaidOut) && Math.abs(toWidth - fromWidth) > SUBPIXEL
    if (!movesHeight && !movesWidth) return

    const way = Math.max(movesHeight ? Math.abs(toHeight - fromHeight) : 0, movesWidth ? Math.abs(toWidth - fromWidth) : 0)
    const time = toValue(options.duration) ?? shiftTime(way)
    const wait = prefersReducedMotion(nodeWindow(node)) ? 0 : paced(time)

    // The transition utilities carry the token's time; only another one is written over them.
    node.style.transitionDuration = time === TWEEN_MS ? "" : `${wait}ms`
    node.style.transitionTimingFunction = way > SHORT_WAY ? LONG_CURVE : ""
    move = { fromHeight, fromWidth, toHeight, toWidth, movesHeight, movesWidth }
    pin(node, move)
    restoreScroll(tops)

    inFlight = true
    tweenStart = performance.now()
    resizing.value = true
    clearTimeout(settleTimer)
    settleTimer = setTimeout(() => {
      inFlight = false
      move = undefined
      resizing.value = false
      // Released once the box has arrived. A size left pinned in pixels stops
      // being a starting point and becomes a cap: content that grows afterwards
      // is clipped, and `max-*` can no longer size the element itself. Only
      // the axes this composable sizes: the other may carry the host's own
      // inline size (a dialog's `width` beside a height-only tween), and
      // clearing it let the box spread to the window's edges.
      if (wantsHeight()) node.style.height = ""
      if (wantsWidth()) node.style.width = ""
      node.style.transitionDuration = ""
      node.style.transitionTimingFunction = ""
      // Re-read rather than trusting the target: the layout around may have
      // moved meanwhile, and the next tween has to start from where it sits.
      // Read after the render that drops the tween's clip, not before: the
      // clip holds a child's margin inside the box, so a box measured with it
      // still on came out taller than it settles (a banner with `mb-4`: 54
      // against 38), and every text change after that, a ticking counter,
      // eased between the two figures once a tick.
      void nextTick(() => {
        if (inFlight) return
        lastHeight = node.offsetHeight
        lastWidth = node.offsetWidth
      })
    }, wait)
  }

  let scrollHost: HTMLElement | null = null

  function teardown() {
    scrollHost?.removeEventListener("scroll", rememberScroll, true)
    scrollHost = null
    scrolled.clear()
    ro?.disconnect()
    mo?.disconnect()
    ro = undefined
    mo = undefined
    cancelFirstRead?.()
    cancelFirstRead = undefined
    clearTimeout(settleTimer)
    clearTimeout(emptyTimer)
    tweening.value = false
    resizing.value = false
    lastHeight = 0
    lastWidth = 0
    laidOut = false
    inFlight = false
    move = undefined
  }

  // Keyed off the element AND the gate: a portalled box remounts on every open,
  // and the teardown has to run on close, when the ref is already gone.
  watch(
    [el, () => toValue(options.enabled) ?? true],
    ([node, enabled]) => {
      teardown()
      if (!enabled || !node) return

      trackScrolled(node.ownerDocument)
      scrollHost = node
      node.addEventListener("scroll", rememberScroll, { capture: true, passive: true })
      // The size a first `retune` eases from, read in the next frame together
      // with every other box mounted in this render, and the transition armed
      // then: a box must not animate in from its pre-content size. Read here,
      // at mount, each box forced a layout of its own: fifty badges arriving
      // in a table's rows laid the page out fifty times inside one click.
      // Until the read, a retune finds no size to ease from and lets the box
      // take its own, which is what a box that has just appeared should do.
      cancelFirstRead = firstRead(nodeWindow(node), {
        read: () => {
          if (inFlight) return
          lastHeight = node.offsetHeight
          lastWidth = node.offsetWidth
          laidOut = node.getClientRects().length > 0
        },
        write: () => (tweening.value = true),
      })

      // Two triggers, since either can move the size alone: the resize observer
      // catches a child growing in place (an image decoding, a list filling
      // in), the mutation observer catches one subtree swapped for another,
      // where every observed box may keep its size. Children are observed,
      // never the element itself — that would feed the pin straight back in.
      const watchChildren = () => {
        if (!ro) return
        ro.disconnect()
        for (const child of Array.from(node.children)) ro.observe(child)
      }
      const win = nodeWindow(node)
      if (typeof win.ResizeObserver !== "undefined") {
        ro = new win.ResizeObserver(() => retune())
        watchChildren()
      }
      if (typeof win.MutationObserver !== "undefined") {
        mo = new win.MutationObserver(() => {
          watchChildren()
          retune()
        })
        mo.observe(node, { childList: true, subtree: true, characterData: true })
      }
    },
    { flush: "post" },
  )

  onBeforeUnmount(teardown)

  return { el, tweening, resizing, retune }
}
