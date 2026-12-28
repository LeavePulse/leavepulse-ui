import { watch } from "vue"
import { nodeWindow } from "./realm"

/** How far a trigger may be carried by the page before what hangs on it lets go, in pixels. */
const NUDGE = 12

/*
 * A card or a tip closes when the page scrolls under it. A browser also scrolls
 * by itself, by a few pixels, to hold the reader's place while something above
 * finishes loading or changes its height (scroll anchoring; Firefox does it
 * often), and that closed a card the moment it had opened. Such a nudge keeps
 * the trigger where it was or close to it: this tells it from a scroll.
 *
 * `nudged()` is asked while the scroll event is being handled.
 */
export function useNudge(open: () => boolean, trigger: () => HTMLElement | null | undefined): () => boolean {
  let nudge = false
  watch(
    open,
    (now, _, onCleanup) => {
      const el = now ? trigger() : null
      if (!el) return
      const win = nodeWindow(el)
      const from = el.getBoundingClientRect()
      const onScroll = () => {
        const at = el.getBoundingClientRect()
        nudge = Math.hypot(at.left - from.left, at.top - from.top) < NUDGE
        win.setTimeout(() => (nudge = false))
      }
      win.addEventListener("scroll", onScroll, { capture: true, passive: true })
      onCleanup(() => win.removeEventListener("scroll", onScroll, true))
    },
    // Before the panel is there: its own listener has to come after this one.
    { flush: "sync" },
  )
  return () => nudge
}
