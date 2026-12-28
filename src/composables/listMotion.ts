import { animateOnce } from "./animateOnce"
import { durationToken, easingToken, prefersReducedMotion } from "./easing"

/** The most of a run one frame may take, in ms: a little over a frame at 30 a second. */
const FRAME_MAX = 40

/*
 * A height moves on the main thread, and the change that adds or removes a row
 * brings more work with it (a toast to put up, a count to draw). On the clock
 * alone one long frame there takes half of the 220 ms and the rows below jump;
 * here it moves them by a frame's worth, and the run ends that much later. No
 * later than twice its length, though: where every frame is slow, or none are
 * drawn at all (a tab in the background), it is simply over.
 */
function playThrough(animation: Animation, view: Window | null): Animation {
  if (!view) return animation
  const end = Number(animation.effect?.getComputedTiming().endTime ?? 0)
  let at = 0
  let last = view.performance.now()
  animation.pause()
  // Not paused any more: finished, or cancelled because the row moves the other way already.
  const over = () => animation.playState !== "paused"
  const cap = view.setTimeout(() => over() || animation.finish(), end * 2)
  const frame = () => {
    if (over()) return view.clearTimeout(cap)
    const now = view.performance.now()
    at += Math.min(now - last, FRAME_MAX)
    last = now
    if (at >= end) {
      view.clearTimeout(cap)
      return animation.finish()
    }
    animation.currentTime = at
    view.requestAnimationFrame(frame)
  }
  view.requestAnimationFrame(frame)
  return animation
}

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
  playThrough(animateOnce(
    row,
    [
      { height: "0px", opacity: 0, transform: "translateY(-4px)", overflow: "hidden" },
      { height: `${h}px`, opacity: 1, transform: "none", overflow: "hidden" },
    ],
    { duration: durationToken("duration-medium", 220, row), easing: easingToken("ease-emphasized", undefined, row) },
  ), row.ownerDocument.defaultView).finished.then(done, done)
}

export function rowOut(el: Element, done: () => void): void {
  const row = el as HTMLElement
  if (prefersReducedMotion(row.ownerDocument.defaultView ?? undefined)) return done()
  const h = row.offsetHeight
  // The list's own gap would otherwise snap shut when the row is finally removed:
  // a negative margin the size of the gap takes it back over the same time.
  const parent = row.parentElement
  const gap = parent ? parseFloat(row.ownerDocument.defaultView!.getComputedStyle(parent).rowGap) || 0 : 0
  playThrough(animateOnce(
    row,
    [
      { height: `${h}px`, opacity: 1, overflow: "hidden" },
      { height: "0px", opacity: 0, overflow: "hidden", paddingTop: "0px", paddingBottom: "0px", marginTop: "0px", marginBottom: gap ? `${-gap}px` : "0px" },
    ],
    { duration: durationToken("duration-medium", 220, row), easing: easingToken("ease-emphasized", undefined, row), fill: "forwards" },
  ), row.ownerDocument.defaultView).finished.then(done, done)
}
