/*
 * LpStepper's rules, apart from its template so they can be tested alone.
 */

/** Which steps a click moves to: `true` and `"completed"` the finished ones, `"all"` every other step. */
export type StepperNavigable = boolean | "completed" | "all"

export type StepState = "completed" | "current" | "pending"

/**
 * Whether a step is a button. Only a stepper the app lets move (`v-model:current`)
 * has any; the current step never is one, since going to it does nothing, and a
 * pending step only under `"all"`, where the flow allows skipping ahead.
 */
export function stepIsNavigable(navigable: StepperNavigable | undefined, state: StepState, bound: boolean): boolean {
  if (!bound || !navigable || state === "current") return false
  return navigable === "all" || state === "completed"
}

/** What `update:current` carries for step `i`: its key when `current` is a key, else its index. */
export function stepValue(current: number | string, steps: ReadonlyArray<{ key?: string }>, i: number): number | string {
  return typeof current === "string" ? (steps[i]?.key ?? i) : i
}
