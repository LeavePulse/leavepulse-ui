import { nodeWindow } from "./realm"
import { nextTick, onBeforeUnmount, onMounted, watch } from "vue"
import { scrollMarginTop } from "./scroll"

/*
 * Where a page lands when the shell changes page. In its own scroll region a
 * router's scrollBehavior never reaches the page, and the shell has to answer
 * the questions a browser answers for a plain site. When the document scrolls
 * (the viewport is the document's scrollingElement) it answers them the same
 * way, so a router without a scrollBehavior behaves as one with it, and one
 * with it lands in the same place:
 *
 *  - back and forward return to where the page was left;
 *  - an address with a hash lands on that anchor, and stays on it while the
 *    page is still growing (a lazily loaded body, images), until the reader
 *    scrolls or a moment has passed;
 *  - a new hash on the same page glides there, once a dialog that started the
 *    jump (a palette, a menu) has let go of the page;
 *  - a reload lands where the page was before it, held while the page loads
 *    its data and grows, until the reader scrolls or a few seconds have passed;
 *  - anything else starts at the top.
 *
 * The router is not needed: what changed is read from the shell's `path` and
 * `hash` props, history position from `popstate`, and positions are keyed by
 * the address the browser shows.
 */

const SETTLE_MS = 1500
/* A reloaded page fetches its data again before it is as tall as it was. */
const RELOAD_SETTLE_MS = 8000
const STORED = "lp:scroll:"
const DIALOG_WAIT_MS = 2000
const SETTLE_STOP = ["wheel", "touchstart", "keydown", "pointerdown"] as const
/* Addresses remembered; a long session over /devices/:id must not grow forever. */
const MAX_POSITIONS = 200

const positions = new Map<string, number>()

/** Records a position, dropping the address visited longest ago past `limit`. */
export function rememberPosition(store: Map<string, number>, key: string, top: number, limit = MAX_POSITIONS): void {
  store.delete(key)
  store.set(key, top)
  if (store.size > limit) store.delete(store.keys().next().value as string)
}

/** The element id a hash names. A malformed escape ("#%E0%A4%A") is taken as written. */
/* The document's own scroller: its box moves with the scroll, the window's does not. */
function isDocument(view: Element): boolean {
  return view === view.ownerDocument.scrollingElement
}

function frameTop(view: Element): number {
  return isDocument(view) ? 0 : view.getBoundingClientRect().top
}

export function hashTargetId(value: string): string {
  const id = value.replace(/^#/, "")
  try {
    return decodeURIComponent(id)
  } catch {
    return id
  }
}

function addressKey(scope: string): string {
  return `${scope}${location.pathname}${location.search}`
}

function reloaded(): boolean {
  const entry = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined
  return entry?.type === "reload" || entry?.type === "back_forward"
}

function stored(key: string): number | undefined {
  try {
    const raw = sessionStorage.getItem(STORED + key)
    const top = raw === null ? NaN : Number(raw)
    return Number.isFinite(top) && top > 0 ? top : undefined
  } catch {
    return undefined
  }
}

function store(key: string, top: number): void {
  try {
    sessionStorage.setItem(STORED + key, String(Math.round(top)))
  } catch {
    return
  }
}

export function useScrollMemory(
  viewport: () => HTMLElement | null | undefined,
  path: () => string | undefined,
  hash: () => string | undefined,
  /** Sets a second region's positions apart from the first's on the same address. */
  scope = "",
  /**
   * What covers the top of the viewport (a sticky header), in px: an anchor
   * lands below it. Not scroll-padding-top on the document, which also makes
   * the browser scroll the page whenever a control in that header takes focus.
   */
  covered: () => number = () => 0,
): void {
  if (typeof window === "undefined") return
  let current = addressKey(scope)
  let shown = path()
  let travelled = false
  let stopHold: (() => void) | undefined
  let pending = 0

  const onPop = () => {
    travelled = true
  }
  window.addEventListener("popstate", onPop)

  function anchor(value: string | undefined): HTMLElement | null {
    if (!value || value === "#") return null
    return document.getElementById(hashTargetId(value))
  }

  function reach(value: string | undefined, behavior: ScrollBehavior): boolean {
    const view = viewport()
    const target = anchor(value)
    if (!view || !target || !view.contains(target)) return false
    const top = target.getBoundingClientRect().top - frameTop(view) + view.scrollTop - scrollMarginTop(target) - covered()
    view.scrollTo({ top: Math.max(0, top), behavior })
    return true
  }

  // Re-applies a landing while the page below it keeps changing size.
  // `alone`: any other scroll meanwhile is undone too. Firefox and Safari land an
  // address with a hash themselves once the page has loaded, after us and under
  // the header, with nothing resized to notice it by.
  function hold(land: () => void, settle = SETTLE_MS, alone = false) {
    stopHold?.()
    const view = viewport()
    const content = view && (isDocument(view) ? view.ownerDocument.body : view.firstElementChild)
    land()
    if (!content) return
    const watcher = new (nodeWindow(content).ResizeObserver)(land)
    const timer = window.setTimeout(() => stop(), settle)
    const scroller: EventTarget = isDocument(view) ? view.ownerDocument : view
    const stop = () => {
      watcher.disconnect()
      scroller.removeEventListener("scroll", land)
      window.clearTimeout(timer)
      for (const name of SETTLE_STOP) window.removeEventListener(name, stop, true)
      if (stopHold === stop) stopHold = undefined
    }
    for (const name of SETTLE_STOP) window.addEventListener(name, stop, { capture: true, passive: true })
    if (alone) scroller.addEventListener("scroll", land, { passive: true })
    watcher.observe(content)
    stopHold = stop
  }

  function arrive() {
    const back = travelled
    travelled = false
    current = addressKey(scope)
    shown = path()
    const view = viewport()
    if (!view) return
    const saved = positions.get(current)
    if (back && saved !== undefined) {
      hold(() => view.scrollTo({ top: saved, behavior: "instant" }))
      return
    }
    if (hash()) {
      hold(() => {
        if (!reach(hash(), "instant")) view.scrollTo({ top: 0, behavior: "instant" })
      })
      return
    }
    stopHold?.()
    view.scrollTo({ top: 0, left: 0, behavior: "instant" })
  }

  function afterDialogs(run: () => void) {
    const since = performance.now()
    const mine = ++pending
    const tick = () => {
      if (mine !== pending) return
      // The document the shell scrolls in: a dialog of the page is not one of a frame's.
      const doc = viewport()?.ownerDocument ?? document
      const locked = doc.querySelector('[role="dialog"]') || nodeWindow(doc).getComputedStyle(doc.body).overflow === "hidden"
      if (locked && performance.now() - since < DIALOG_WAIT_MS) requestAnimationFrame(tick)
      else run()
    }
    requestAnimationFrame(tick)
  }

  watch(
    path,
    () => {
      const view = viewport()
      if (view) rememberPosition(positions, current, view.scrollTop)
      void nextTick(() => requestAnimationFrame(arrive))
    },
    { flush: "pre" },
  )

  watch(hash, (next, previous) => {
    if (next === previous) return
    if (path() !== shown) return
    afterDialogs(() => {
      travelled = false
      if (!reach(next, "smooth")) viewport()?.scrollTo({ top: 0, behavior: "smooth" })
    })
  })

  const keep = () => {
    const view = viewport()
    if (view) store(current, view.scrollTop)
  }
  const onHidden = () => {
    if (document.visibilityState === "hidden") keep()
  }
  window.addEventListener("pagehide", keep)
  document.addEventListener("visibilitychange", onHidden)

  onMounted(() => {
    if (hash()) {
      requestAnimationFrame(() => hold(() => void reach(hash(), "instant"), SETTLE_MS, true))
      return
    }
    const saved = reloaded() ? stored(current) : undefined
    const view = viewport()
    if (saved !== undefined && view) requestAnimationFrame(() => hold(() => view.scrollTo({ top: saved, behavior: "instant" }), RELOAD_SETTLE_MS))
  })

  onBeforeUnmount(() => {
    stopHold?.()
    pending += 1
    window.removeEventListener("popstate", onPop)
    window.removeEventListener("pagehide", keep)
    document.removeEventListener("visibilitychange", onHidden)
  })
}
