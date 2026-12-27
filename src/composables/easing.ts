import { forcedReduced, paced } from "./motionLevel"
import { isPrinting } from "./printing"
/*
 * Easing curves for animations driven in JAVASCRIPT rather than by CSS.
 *
 * Most of the kit eases with a CSS custom property — `var(--ease-travel)` and
 * friends in tokens.css. A few animations cannot: they interpolate a NUMBER
 * that several elements then derive from (LpProgress drives an arc and its
 * counter off one value; LpPie sweeps a clip path; LpNumberFlow moves a figure
 * its digit columns are computed from). There is no property to transition, so
 * the curve has to be a function.
 *
 * These are the counterparts of the CSS tokens, kept together so a component
 * picks a named feel instead of open-coding a polynomial — which is how the
 * curve in LpProgress and the one in LpNumberFlow drifted apart while a comment
 * in each still claimed they matched.
 *
 * They are approximations of the cubic-beziers, not exact ports: a bezier needs
 * solving per frame, and for these the shape is what matters, not the decimals.
 * Change one and change its token in tokens.css.
 */

/**
 * Should things move less? The device's setting, unless the app's config
 * decides (`lpConfig({ motion })`).
 *
 * Written out in eight places before this, in two different shapes — some
 * guarded against SSR, some not, which is a crash in a Nuxt app rather than a
 * style difference. Anything that animates asks here.
 *
 * A plain function, not a reactive composable: it is read at the moment an
 * animation starts, and a component that also needs to RE-RENDER when the
 * setting changes mid-session should use `usePrefersReducedMotion`.
 *
 * Which one to use: a one-off animation reads this as it starts; anything that
 * keeps running (a loop, a spring, a video) follows the reactive one or the
 * media query's own change event, so it stops without a new action; a CSS
 * transition uses `prefers-reduced-motion` in CSS.
 *
 * `win` is the window to ask, for a caller inside an LpFrame. True as well
 * while that window is being printed: paper has no second frame.
 */
export const prefersReducedMotion = (win?: Window): boolean => {
  const target = win ?? (typeof window === "undefined" ? undefined : window)
  return isPrinting(target) || (forcedReduced() ?? target?.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)
}

/*
 * Where a motion token is read from. A scoped theme (LpThemeProvider) or an
 * LpFrame declares its tokens on its own element or document, so a caller with
 * an element at hand passes it; without one it is the page's root.
 */
type TokenScope = Element | Document

function readToken(name: string, scope?: TokenScope): string | null {
  if (typeof window === "undefined") return null
  const el = scope ? ("documentElement" in scope ? scope.documentElement : scope) : document.documentElement
  const view = el.ownerDocument?.defaultView ?? window
  if (!view.getComputedStyle) return null
  return view.getComputedStyle(el).getPropertyValue(`--${name}`).trim()
}

/**
 * A motion token's value, for an API that cannot take a `var()`.
 *
 * The Web Animations API and SVG's SMIL both want a literal easing string, so
 * three call sites had `cubic-bezier(0.2, 0, 0, 1)` typed out — the value of
 * `--ease-emphasized`, copied. A theme that retuned the token moved everything
 * except those, and nothing said they were meant to match.
 *
 * Reading the custom property keeps them themeable. The fallback covers SSR and
 * the frame before tokens are applied.
 */
export const easingToken = (
  name: "ease-emphasized" | "ease-travel" | "ease-settle" | "ease-spring",
  fallback = "cubic-bezier(0.2, 0, 0, 1)",
  scope?: TokenScope,
): string => readToken(name, scope) || fallback

/**
 * A duration token in milliseconds, for an animation or a timer driven in
 * script. Same reasoning as `easingToken`: a typed-out 220 would not follow a
 * theme that retunes the token.
 */
export const durationToken = (
  name: "duration-fast" | "duration-medium" | "duration-slow",
  fallback = 220,
  scope?: TokenScope,
): number => {
  const raw = readToken(name, scope)
  if (raw === null) return fallback
  const ms = Number.parseFloat(raw)
  return Number.isFinite(ms) ? (raw.endsWith("ms") || !raw.endsWith("s") ? ms : ms * 1000) : fallback
}

/**
 * Comes to rest — `--ease-settle`'s shape without the overshoot.
 *
 * Gently decelerating: the value keeps moving visibly for most of the travel
 * instead of arriving early and then creeping. Use it wherever a figure counts
 * up to something, so the digits keep turning across the whole duration.
 */
export const easeOut = (t: number): number => 1 - (1 - t) ** 2

/**
 * Travels a distance the eye follows — the JS form of `--ease-travel`.
 *
 * Nearly linear, and deliberately so: an ease-out spends about half its
 * duration covering the last tenth of the path, so a stroke or sweep animated
 * with one flashes past and then visibly creeps. Use this wherever the journey
 * is the content — a line drawing itself, a wipe crossing a plot, a circle
 * sweeping open.
 *
 * The ease is applied only near the ends, and the finish is NOT flattened onto
 * the target: the motion is still moving when it lands, which is what keeps
 * the tail short.
 */
export const easeTravel = (t: number): number => {
  // Smooth the first and last ~20% and run straight through the middle.
  const EDGE = 0.2
  if (t < EDGE) return (t * t) / (2 * EDGE) + t * 0.1
  if (t > 1 - EDGE) {
    const r = 1 - t
    return 1 - ((r * r) / (2 * EDGE) + r * 0.1)
  }
  const head = (EDGE * EDGE) / (2 * EDGE) + EDGE * 0.1
  return head + ((t - EDGE) / (1 - 2 * EDGE)) * (1 - 2 * head)
}

/**
 * A cubic-bezier as a function of time, solved per call.
 *
 * The curves above are hand-shaped stand-ins for tokens a component reaches for
 * by feel. A tween that has to match a CSS transition running beside it (a
 * slice's arc easing while its colour and lift move on `--ease-emphasized`)
 * needs the token's actual curve, and a theme may retune it — so this reads the
 * four numbers and solves for them rather than approximating one fixed shape.
 *
 * Newton's method on x(s) = t, falling back to bisection where the slope is
 * too flat to step on; a handful of iterations is far below a pixel.
 */
export const cubicBezier = (x1: number, y1: number, x2: number, y2: number) => {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const x = (s: number) => ((ax * s + bx) * s + cx) * s
  const y = (s: number) => ((ay * s + by) * s + cy) * s
  const dx = (s: number) => (3 * ax * s + 2 * bx) * s + cx

  return (t: number): number => {
    if (t <= 0) return 0
    if (t >= 1) return 1
    let s = t
    for (let i = 0; i < 6; i++) {
      const err = x(s) - t
      if (Math.abs(err) < 1e-5) return y(s)
      const slope = dx(s)
      if (Math.abs(slope) < 1e-6) break
      s -= err / slope
    }
    let lo = 0
    let hi = 1
    s = t
    for (let i = 0; i < 20; i++) {
      const v = x(s)
      if (Math.abs(v - t) < 1e-5) break
      if (v < t) lo = s
      else hi = s
      s = (lo + hi) / 2
    }
    return y(s)
  }
}

/**
 * An easing token as a function, for a value tweened in script.
 *
 * Anything the token does not spell as a `cubic-bezier()` (a keyword, a
 * `linear()` list) falls back to `easeOut`, which has the same "arrives and
 * settles" intent as every curve the kit defines.
 */
export const tokenEase = (
  name: "ease-emphasized" | "ease-travel" | "ease-settle",
  scope?: TokenScope,
): ((t: number) => number) => {
  const match = /cubic-bezier\(([^)]+)\)/.exec(easingToken(name, undefined, scope))
  const n = match?.[1].split(",").map((p) => Number.parseFloat(p))
  return n && n.length === 4 && n.every(Number.isFinite)
    ? cubicBezier(n[0], n[1], n[2], n[3])
    : easeOut
}

/**
 * How far through its flight a rolling number is, 0..1.
 *
 * A frame's timestamp is when the frame began, which can be a moment before
 * the flight's start was read: unclamped, that gave a negative fraction, the
 * curve ran backwards, and a count up from 0 showed a minus sign on its first
 * frame ("-0", or "-373" mid-roll in a padded row).
 */
export function flightFraction(now: number, started: number, duration: number): number {
  if (duration <= 0) return 1
  return Math.min(1, Math.max(0, (now - started) / paced(duration)))
}
