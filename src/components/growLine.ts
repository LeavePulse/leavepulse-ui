/*
 * A line that grows along its length instead of fading in: LpLink's `reveal`
 * underline and LpSplitPane's divider highlight move the same way, on the same
 * tokens. Each is drawn at scale 0 on its long axis and scaled to 1 when it
 * should show; this is the motion between the two.
 *
 * Reduced motion drops the travel, not the feedback: the line still appears,
 * it just stops sweeping.
 *
 * Spelled out as whole literals, for an element and for a host's ::after,
 * because the consuming app scans these files as TEXT and never emits a class
 * assembled at runtime.
 */
export const GROW_LINE = {
  /** On an element of its own. */
  element:
    "transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none",
  /** On the host's ::after. */
  after:
    "after:transition-transform after:duration-[var(--duration-medium)] after:ease-[var(--ease-emphasized)] motion-reduce:after:transition-none",
} as const
