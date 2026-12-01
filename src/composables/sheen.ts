import { durationToken, easingToken, prefersReducedMotion } from "./easing"
import { nodeWindow } from "./realm"

/*
 * A soft band of light passing once across an element: "this is what was
 * just taken". LpCopyButton runs it over the field it copies from (its
 * `sheen` prop); anything that copies some other way (a Ctrl+C on a row, a
 * "Copy" item in a menu) calls it on the same text, so a copy looks the same
 * whichever route it came by.
 *
 *   sheenOnce(fieldEl)
 *
 * It paints a background image for the length of the pass and nothing else:
 * no class, no inline style left behind, the element's own background colour
 * shows through around the band. The band is the brand colour, faint, and
 * crosses in the reading direction. Under reduced motion it does not run.
 */
export function sheenOnce(el: Element | null | undefined): Animation | null {
  if (!el || !("animate" in el)) return null
  const win = nodeWindow(el)
  if (prefersReducedMotion(win)) return null
  const rtl = win.getComputedStyle(el).direction === "rtl"
  const band =
    "linear-gradient(100deg, transparent 38%, color-mix(in oklab, var(--color-brand) 22%, transparent) 50%, transparent 62%)"
  const frame = (x: string): Keyframe => ({
    backgroundImage: band,
    backgroundSize: "250% 100%",
    backgroundRepeat: "no-repeat",
    backgroundPosition: `${x} 0`,
  })
  const [from, to] = rtl ? ["0%", "100%"] : ["100%", "0%"]
  return el.animate([frame(from), frame(to)], {
    duration: durationToken("duration-slow", 320, el) * 2,
    easing: easingToken("ease-travel", undefined, el),
  })
}
