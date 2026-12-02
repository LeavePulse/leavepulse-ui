import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"

/*
 * A chip leaving a row of chips or a line of text: it fades and shrinks while
 * its width (and the gap after it) closes, so the neighbours glide into the
 * place it held instead of jumping when it is finally taken out. FileChips'
 * TransitionGroup leaves through it, and so does the ghost the editor shows
 * of an inline chip that was deleted. Reduced motion: done at once.
 */
export function chipLeave(el: Element, done: () => void): Animation | undefined {
  const box = el as HTMLElement
  const win = box.ownerDocument.defaultView ?? undefined
  if (prefersReducedMotion(win) || typeof box.animate !== "function" || !box.isConnected) {
    done()
    return undefined
  }
  const width = box.getBoundingClientRect().width
  const parent = box.parentElement
  const gap = parent && win ? Number.parseFloat(win.getComputedStyle(parent).columnGap) || 0 : 0
  box.style.overflow = "hidden"
  box.style.whiteSpace = "nowrap"
  const animation = box.animate(
    [
      { width: `${width}px`, marginInlineEnd: "0px", opacity: 1, scale: "1" },
      { width: "0px", marginInlineEnd: `${-gap}px`, opacity: 0, scale: "0.75" },
    ],
    { duration: durationToken("duration-medium", undefined, box), easing: easingToken("ease-emphasized", undefined, box), fill: "forwards" },
  )
  animation.onfinish = () => done()
  animation.oncancel = () => done()
  return animation
}
