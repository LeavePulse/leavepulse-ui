/*
 * What the two calendars (LpCalendar, LpRangeCalendar) and the two pickers
 * around them (LpDatePicker, LpDateRangePicker) share. reka draws a single and
 * a range calendar with different components, so the markup cannot be one
 * template; the look and the text can, and keeping them here is what stops the
 * pair drifting apart again (one had translatable month buttons, the other
 * English ones).
 */
import { onScopeDispose, watch, type Ref } from "vue"
import { prefersReducedMotion } from "../composables/easing"
import { useLook } from "../looks/look"
import { CONTROL_SIZE } from "./controlSize"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

export interface CalendarLabels extends Record<string, string> {
  previous: string
  next: string
}

export const CALENDAR_LABELS: CalendarLabels = { previous: "Previous month", next: "Next month" }

/** The card a bare calendar draws; a popover around it removes the frame. */
export const CALENDAR_FRAME = "inline-block rounded-card border border-line bg-surface-raised p-3"

export const CALENDAR_NAV =
  "flex size-8 items-center justify-center rounded-control text-muted outline-none lp-press hover:bg-surface-soft hover:text-ink active:scale-90 motion-reduce:active:scale-100 focus-visible:ring-2 focus-visible:ring-ring"

/** The field a picker shows before it opens. */
export const PICKER_TRIGGER =
  "group flex w-full items-center gap-2 rounded-control border bg-surface-soft px-3 text-left text-ink outline-none lp-state-size focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:border-brand disabled:cursor-not-allowed disabled:opacity-55"

export const PICKER_SIZE = CONTROL_SIZE

export function pickerTone(invalid: boolean): string {
  return invalid ? "border-danger focus-visible:ring-danger-soft" : "border-line focus-visible:border-brand"
}

/*
 * The clear button sits beside the trigger, not inside it (a button in a
 * button is invalid and was unreachable by keyboard), positioned over the
 * spacer the trigger leaves for it just before the chevron: gap-2 + 15px
 * chevron + px-3 from the right edge.
 */
export const PICKER_CLEAR =
  "absolute top-1/2 right-[calc(0.75rem+15px+0.5rem)] flex -translate-y-1/2 items-center rounded-sm text-muted outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"

/** Presets: a scrolling row over the calendar on a phone, a column beside it from `sm`. */
export const PICKER_PRESETS =
  "flex gap-1 overflow-x-auto border-b border-line p-2 sm:flex-col sm:overflow-visible sm:border-r sm:border-b-0"

export const PICKER_PRESET =
  "shrink-0 rounded-control px-2.5 py-1.5 text-left text-sm whitespace-nowrap text-muted outline-none lp-state hover:bg-surface-soft hover:text-ink focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-brand-soft aria-pressed:text-ink"

/** The props the two pickers share. */
export interface PickerFieldProps {
  clearable?: boolean
  disabled?: boolean
  invalid?: boolean
  /** A message under the picker, as on LpInput: it marks it invalid and shows under it (what `form.field()` hands it). */
  error?: string
  size?: "sm" | "md" | "lg"
  /** Locale of the shown date and the calendar; defaults to reka's ConfigProvider, then the browser. */
  locale?: string
  /**
   * The right-click menu on the field (also Shift+F10 / the menu key): the
   * picker's shortcuts, Copy, Paste, Clear. False leaves the browser's own
   * menu. Words: scope "menu".
   */
  menu?: boolean
  /** The app's own items, below the picker's. */
  menuItems?: ContextMenuItemDef[]
}

/** The parts of the field the two pickers share (PickerField), in their `ui` tables. */
export type PickerFieldPart = "root" | "trigger" | "icon" | "value" | "chevron" | "panel" | "presets" | "preset" | "clear"

/** The classes PickerField's parts have by default; the picker's own `ui` lands on top. */
export function pickerFieldUi(size: "sm" | "md" | "lg", presetsClass: string): Record<PickerFieldPart, string> {
  return {
    root: "relative w-full",
    trigger: `${PICKER_TRIGGER} ${PICKER_SIZE[size]}`,
    icon: "shrink-0 text-muted",
    value: "min-w-0 flex-1",
    chevron:
      "shrink-0 text-muted transition-transform duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] group-data-[state=open]:rotate-180 motion-reduce:transition-none",
    panel: "flex w-auto max-w-[calc(100vw-1rem)] flex-col rounded-card p-0 sm:flex-row",
    presets: `${PICKER_PRESETS} ${presetsClass}`,
    preset: PICKER_PRESET,
    clear: PICKER_CLEAR,
  }
}

/*
 * A picker closing on a pick: the chosen day lights first, then the panel
 * leaves. Closing in the same tick as the pick had the selection, the field's
 * text and the panel's exit all move at once, which read as a jump and a snap.
 * At once under reduced motion or a stepped look; a new pick restarts the wait,
 * and reopening or unmounting cancels it.
 */
export const PICK_SETTLE_MS = 180

export function useCloseAfterPick(open: Ref<boolean>) {
  const look = useLook()
  let timer: ReturnType<typeof setTimeout> | undefined
  const cancel = () => clearTimeout(timer)
  watch(open, (now) => now && cancel())
  onScopeDispose(cancel)
  return function closeAfterPick() {
    cancel()
    if (prefersReducedMotion() || look.value.motion === "stepped") {
      open.value = false
      return
    }
    timer = setTimeout(() => (open.value = false), PICK_SETTLE_MS)
  }
}
