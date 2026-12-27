import { onScopeDispose, getCurrentScope, ref, toValue, type MaybeRefOrGetter, type Ref } from "vue"
import { motionSpeed } from "./motionLevel"
import { prefersReducedMotion } from "./easing"

/*
 * A number that moves like a thing with mass: toward its target on a spring,
 * starting from whatever speed it already had. The piece every gesture in the
 * kit ends on, so a release never has a seam: a flicked divider, a thrown
 * card, a dragged knob let go keep the hand's speed and settle from there,
 * instead of starting a fresh curve from rest.
 *
 *   const x = useSpring(0, { bounce: 40 })
 *   x.to(1)                       // spring to 1
 *   x.to(0, { velocity: v })      // from a release at v units/s
 *   x.set(0.3)                    // jump (a drag following the finger)
 *   <div :style="{ translate: `${x.value.value * 100}px` }" />
 *
 * Feel is one knob, `bounce` 0..100 (50 as tuned, 0 no ring, 100 two visible
 * rebounds), or exact `stiffness`/`damping`/`mass`. Under reduced motion every
 * move lands at once. The frame loop parks itself once settled.
 */
export interface SpringFeel {
  /** 0..100: how much it rings past its target. Ignored when stiffness is given. */
  bounce?: number
  stiffness?: number
  damping?: number
  mass?: number
}

/** stiffness/damping/mass for a bounce 0..100 (damping ratio 0.85 at 0, 0.41 at 50, 0.20 at 100). */
export function springOf(bounce = 50): { stiffness: number; damping: number; mass: number } {
  const b = Math.min(100, Math.max(0, bounce))
  const k = 0.08 + 0.0016 * b
  const d = 0.62 + 0.002 * b
  return { stiffness: 3600 * k, damping: -60 * Math.log(d), mass: 1 }
}

/** A motion-v transition with the same feel. */
export function springTransition(feel: SpringFeel = {}): { type: "spring"; stiffness: number; damping: number; mass: number } {
  const s = feel.stiffness !== undefined ? { stiffness: feel.stiffness, damping: feel.damping ?? 30, mass: feel.mass ?? 1 } : springOf(feel.bounce)
  return { type: "spring", ...s }
}

/** One step of a damped spring (semi-implicit Euler), seconds. Pure: shared by the composable and the tests. */
export function stepSpring(
  state: { x: number; v: number },
  target: number,
  dt: number,
  s: { stiffness: number; damping: number; mass: number },
): { x: number; v: number } {
  const a = (s.stiffness * (target - state.x) - s.damping * state.v) / s.mass
  const v = state.v + a * dt
  return { x: state.x + v * dt, v }
}

/**
 * The same spring as a CSS / Web Animations easing: a `linear()` curve
 * sampled from rest to rest, and the time it takes to settle (ms). For a
 * one-shot move with no hand in it (a chip flying in), where a frame loop per
 * element would be waste:
 *
 *   const { easing, duration } = springEasing(40)
 *   el.animate([{ translate: "0 -16px" }, { translate: "0 0" }], { easing, duration })
 */
export function springEasing(bounce = 50): { easing: string; duration: number } {
  const s = springOf(bounce)
  const dt = 1 / 60
  let state = { x: 0, v: 0 }
  const points = ["0"]
  let t = 0
  while (t < 3) {
    for (let i = 0; i < 4; i++) state = stepSpring(state, 1, dt / 4, s)
    t += dt
    points.push(String(Math.round(state.x * 1000) / 1000))
    if (Math.abs(1 - state.x) < 0.002 && Math.abs(state.v) < 0.05) break
  }
  points[points.length - 1] = "1"
  return { easing: `linear(${points.join(",")})`, duration: Math.round(t * 1000) }
}

/** Velocity (units per second) from the last pointer samples: the speed a release carries into its spring. */
export function releaseVelocity(samples: readonly { t: number; x: number }[], windowMs = 80): number {
  if (samples.length < 2) return 0
  const last = samples[samples.length - 1]!
  let first = samples[samples.length - 2]!
  for (let i = samples.length - 2; i >= 0; i--) {
    if (last.t - samples[i]!.t > windowMs) break
    first = samples[i]!
  }
  const dt = (last.t - first.t) / 1000
  return dt > 0 ? (last.x - first.x) / dt : 0
}

export interface Spring {
  /** The moving value. */
  value: Ref<number>
  /** Its speed, units per second. */
  velocity: Ref<number>
  /** Where it is heading. */
  target: Ref<number>
  /** Spring to `target`, from the current speed or the one given (a release). Resolves when it settles. */
  to: (target: number, options?: { velocity?: number }) => Promise<void>
  /** Jump there and stop (a drag following the finger). */
  set: (value: number) => void
  stop: () => void
}

const REST = 0.0005

export function useSpring(initial = 0, feel: MaybeRefOrGetter<SpringFeel> = {}, view?: () => Window | null | undefined): Spring {
  const value = ref(initial)
  const velocity = ref(0)
  const target = ref(initial)
  let frame = 0
  let last = 0
  let settle: (() => void) | null = null

  const params = () => {
    const f = toValue(feel)
    return f.stiffness !== undefined ? { stiffness: f.stiffness, damping: f.damping ?? 30, mass: f.mass ?? 1 } : springOf(f.bounce)
  }
  const win = () => view?.() ?? (typeof window === "undefined" ? undefined : window)

  function finish() {
    value.value = target.value
    velocity.value = 0
    frame = 0
    settle?.()
    settle = null
  }

  function tick(now: number) {
    const dt = Math.min(0.064, Math.max(0, (now - last) / 1000)) * motionSpeed()
    last = now
    const s = params()
    // Substeps keep a stiff spring stable on a slow frame.
    let state = { x: value.value, v: velocity.value }
    const steps = Math.max(1, Math.ceil(dt / 0.004))
    for (let i = 0; i < steps; i++) state = stepSpring(state, target.value, dt / steps, s)
    value.value = state.x
    velocity.value = state.v
    const scale = Math.max(1, Math.abs(target.value))
    if (Math.abs(target.value - state.x) < REST * scale && Math.abs(state.v) < REST * 60 * scale) return finish()
    frame = win()!.requestAnimationFrame(tick)
  }

  function to(next: number, options: { velocity?: number } = {}): Promise<void> {
    target.value = next
    if (options.velocity !== undefined) velocity.value = options.velocity
    const w = win()
    if (!w || prefersReducedMotion(w)) {
      finish()
      return Promise.resolve()
    }
    const done = new Promise<void>((resolve) => {
      const previous = settle
      settle = () => {
        previous?.()
        resolve()
      }
    })
    if (!frame) {
      last = w.performance.now()
      frame = w.requestAnimationFrame(tick)
    }
    return done
  }

  function stop() {
    if (frame) win()?.cancelAnimationFrame(frame)
    frame = 0
    velocity.value = 0
    settle?.()
    settle = null
  }

  function set(next: number) {
    stop()
    value.value = next
    target.value = next
  }

  if (getCurrentScope()) onScopeDispose(stop)
  return { value, velocity, target, to, set, stop }
}
