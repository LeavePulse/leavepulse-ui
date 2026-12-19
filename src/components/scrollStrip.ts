/** The look of a scrolling row's previous and next buttons (LpScrollStrip, the app shell's header actions). */
const STRIP_BUTTON_LOOK =
  "grid size-7 place-items-center rounded-full border border-line bg-surface-raised text-muted shadow-sm outline-none transition-[opacity,color] duration-(--duration-fast) ease-(--ease-emphasized) hover:text-ink motion-reduce:transition-none"
export const STRIP_BUTTON = `absolute top-1/2 z-10 -translate-y-1/2 ${STRIP_BUTTON_LOOK}`
/** The same buttons in the flow beside the row, overlapping its edges, for a row whose box must stay out of positioning (the shell's header). */
export const STRIP_BUTTON_BESIDE = `relative z-10 shrink-0 self-center ${STRIP_BUTTON_LOOK}`
