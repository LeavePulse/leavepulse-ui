import { animateOnce } from "./animateOnce"
import { durationToken, easingToken, prefersReducedMotion } from "./easing"

/*
 * JS hooks for a TransitionGroup whose rows should open and close by their
 * height, not only fade: a row that faded out still held its space for a
 * moment, then everything under it jumped up. Use with `:css="false"`.
 *
 *   <TransitionGroup tag="ul" :css="false" @enter="rowIn" @leave="rowOut">
 *
 * The row grows from 0 to its height while fading in (and slipping down a few
 * px), and shrinks back to 0 while fading out. Under reduced motion it is
 * simply there or gone.
 */
export function rowIn(el: Element, done: () => void): void {
  const row = el as HTMLElement
  if (prefersReducedMotion(row.ownerDocument.defaultView ?? undefined)) return done()
  const h = row.offsetHeight
  animateOnce(
    row,
    [
      { height: "0px", opacity: 0, transform: "translateY(-4px)", overflow: "hidden" },
      { height: `${h}px`, opacity: 1, transform: "none", overflow: "hidden" },
    ],
    { duration: durationToken("duration-medium", 220, row), easing: easingToken("ease-emphasized", undefined, row) },
  ).finished.then(done, done)
}

export function rowOut(el: Element, done: () => void): void {
  const row = el as HTMLElement
  if (prefersReducedMotion(row.ownerDocument.defaultView ?? undefined)) return done()
  const h = row.offsetHeight
  // The list's own gap would otherwise snap shut when the row is finally removed:
  // a negative margin the size of the gap takes it back over the same time.
  const parent = row.parentElement
  const gap = parent ? parseFloat(row.ownerDocument.defaultView!.getComputedStyle(parent).rowGap) || 0 : 0
  animateOnce(
    row,
    [
      { height: `${h}px`, opacity: 1, overflow: "hidden" },
      { height: "0px", opacity: 0, overflow: "hidden", paddingTop: "0px", paddingBottom: "0px", marginTop: "0px", marginBottom: gap ? `${-gap}px` : "0px" },
    ],
    { duration: durationToken("duration-medium", 220, row), easing: easingToken("ease-emphasized", undefined, row), fill: "forwards" },
  ).finished.then(done, done)
}
