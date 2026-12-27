import { computed, type ComputedRef } from "vue"
import { motionSpeed } from "./motionLevel"
import { usePrefersReducedMotion } from "./useReducedMotion"
import { useLook } from "../looks/look"

/*
 * Shared motion-v transition for an element that FLIES to a new position rather
 * than cutting to it: the sliding "pill" indicator in LpTabs, LpSegmented and
 * LpPagination (a shared layoutId element under the active item), and LpChart's
 * tooltip trailing the cursor. One spring per feel keeps them consistent, and
 * every preset collapses to an instant move when the OS prefers reduced motion.
 *
 * Three feels, because the jobs want different things:
 *
 *   "pill"   — snappy. The move is a direct answer to a click, so it should read
 *              as already-arrived: high stiffness, almost no visible travel.
 *   "float"  — trailing. The element chases a continuously moving pointer, so it
 *              wants perceptible lag and a soft landing; a pill-stiff spring
 *              tracks the cursor so exactly that it reads as jitter, not motion.
 *   "layout" — a box resizing or a block moving to a new place (motion-v
 *              `layout`): LpTabs' panel height, a block dropped in LayoutCanvas.
 *              As quick as the pill, a touch more damped and lighter, so a
 *              large box lands without a wobble at its edge.
 */
export type PillTransition =
  | { duration: number }
  | Readonly<{ type: "spring"; stiffness: number; damping: number; mass?: number }>

export type PillFeel = "pill" | "float" | "layout"

type Spring = Readonly<{ type: "spring"; stiffness: number; damping: number; mass?: number }>

// Frozen: every consumer holds the same object, so one write would retune them all.
const SPRING: Readonly<Record<PillFeel, Spring>> = Object.freeze({
  pill: Object.freeze({ type: "spring", stiffness: 520, damping: 40 }),
  float: Object.freeze({ type: "spring", stiffness: 210, damping: 26 }),
  layout: Object.freeze({ type: "spring", stiffness: 520, damping: 42, mass: 0.9 }),
})

export function usePillTransition(feel: PillFeel = "pill"): ComputedRef<PillTransition> {
  const reduceMotion = usePrefersReducedMotion()
  const look = useLook()
  // A stepped look (pixel) moves in steps: a glide on a spring has no place there, the pill lands at once.
  return computed<PillTransition>(() => {
    if (reduceMotion.value || look.value.motion === "stepped") return { duration: 0 }
    const pace = motionSpeed()
    const spring = SPRING[feel]
    // The same curve in less or more time: stiffness goes with the square of the pace.
    return pace === 1 ? spring : { ...spring, stiffness: spring.stiffness * pace ** 2, damping: spring.damping * pace }
  })
}

/*
 * The same feels as a step function, for a follower that cannot be driven by
 * motion-v.
 *
 * LpChart's readout is positioned inside its own plot, so it can hand motion-v
 * an absolute target and let the library do the work. LpTooltip's panel is
 * portalled into <body> and placed by reka; all it can contribute is an offset
 * on top of that, which no declarative animation owns — so it integrates the
 * spring itself, one frame at a time.
 *
 * Two mechanisms, then, but one place to tune them. The constants below are NOT
 * the motion-v pair reused: an explicit integrator needs a mass-normalised
 * stiffness and a damping ratio, and feeding it motion-v's numbers produced a
 * spring so slack the panel crept toward the cursor and never arrived. They are
 * matched by feel and kept beside their motion-v counterparts so that a change
 * to one is an obvious prompt to check the other.
 */
/** The feels a pointer follower uses; "layout" is a motion-v layout move only. */
export type StepFeel = Exclude<PillFeel, "layout">

const STEP_SPRING: Record<StepFeel, { stiffness: number; damping: number }> = {
  // Critically damped: reaches the target quickly, never past it.
  pill: { stiffness: 420, damping: 41 },
  float: { stiffness: 260, damping: 32 },
}

export interface SpringState {
  /** Current position; seed it with the start value. */
  value: number
  /** Current velocity; seed with 0. */
  velocity: number
}

export function springStep(
  state: SpringState,
  target: number,
  feel: StepFeel = "float",
  /** Frame time in seconds; clamped so a backgrounded tab can't explode it. */
  dt = 1 / 60,
): SpringState {
  const { stiffness, damping } = STEP_SPRING[feel]
  const step = Math.min(dt, 1 / 30) * Math.min(2, motionSpeed())
  const force = (target - state.value) * stiffness
  const drag = state.velocity * damping
  const velocity = state.velocity + (force - drag) * step
  return { value: state.value + velocity * step, velocity }
}

/** True once a spring is close enough to its target to stop animating. */
export const springSettled = (state: SpringState, target: number): boolean =>
  Math.abs(target - state.value) < 0.3 && Math.abs(state.velocity) < 0.3
