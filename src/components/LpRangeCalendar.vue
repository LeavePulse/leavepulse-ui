<script lang="ts">
import type { CalendarLabels } from "./calendar"

export default { inheritAttrs: false }

/** The range calendar's parts, for its `ui` prop, `lpConfig({ ui: { rangeCalendar } })` and `[data-part]` CSS. */
export type RangeCalendarPart = "root" | "header" | "nav" | "heading" | "months" | "grid" | "weekdays" | "weekday" | "week" | "cell" | "day"

/** The month buttons' names; the same shape as LpCalendar's. */
export type RangeCalendarLabels = CalendarLabels

/** How a range changed: picked by two clicks, an end reshaped, or set from the right-click menu. */
export type RangeChange = { via: "pick" | "drag" | "keyboard" | "menu" }
</script>

<script setup lang="ts">
/*
 * Inline range calendar (reka RangeCalendar). Like LpCalendar the model is ISO
 * strings, here `{ start, end }`, both inclusive. A range is emitted only once
 * both ends are picked: the half-picked state lives inside the calendar, so a
 * consumer never sees a range with a missing end.
 *
 * Ranges can be pressed out the way text is selected on a phone: drag across
 * days to pick one, or grab either end of a finished range and drag it, across
 * rows and into the other month; dragging past the other end flips them. Shift+arrows move the
 * focused end from the keyboard. A reshape emits with `{ via: "drag" }` (or
 * "keyboard"), so a popover around the calendar can stay open while the user
 * fine-tunes instead of closing on the first nudge.
 */
import { HOLD_TO_DRAG_MS, TOUCH_SLOP } from "../composables/gesture"
import { type DateValue, today } from "@internationalized/date"
import {
  type DateRange as RekaRange,
  RangeCalendarCell,
  RangeCalendarCellTrigger,
  RangeCalendarGrid,
  RangeCalendarGridBody,
  RangeCalendarGridHead,
  RangeCalendarGridRow,
  RangeCalendarHeadCell,
  RangeCalendarHeader,
  RangeCalendarHeading,
  RangeCalendarNext,
  RangeCalendarPrev,
  RangeCalendarRoot,
} from "reka-ui"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { CALENDAR_FRAME, CALENDAR_LABELS, CALENDAR_NAV } from "./calendar"
import { allowedRange, type DateRange, formatRange, monthOf, normalizeRange, parseIsoDay, reshapeRange, sameRange, todayIso, weekOf } from "./dateRange"
import LpIcon from "./LpIcon.vue"
import { useLocale } from "../composables/useLocale"
import { useTimeConfig } from "../composables/useTimeConfig"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

const props = withDefaults(
  defineProps<{
    /** Selected range, ISO "YYYY-MM-DD" ends (v-model). */
    modelValue?: DateRange
    min?: string
    max?: string
    /** Days that cannot be picked at all. */
    isDisabled?: (iso: string) => boolean
    /** Days a range may not include (struck through, and a range cannot span them). */
    isDateUnavailable?: (iso: string) => boolean
    /** Months shown side by side. */
    months?: number
    /** Longest allowed range, in days. */
    maximumDays?: number
    locale?: string
    weekdayFormat?: "narrow" | "short" | "long"
    /** First column of the grid: 0 Sunday … 6 Saturday. Defaults to lpConfig's `time.weekStart`, else Sunday. */
    weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6
    labels?: Partial<RangeCalendarLabels>
    /**
     * Class overrides per part: root (the card), header (the month row), nav (the
     * previous and next buttons), heading (the month name), months (the row of
     * month grids), grid (one month), weekdays (the weekday row), weekday (one
     * weekday name), week (one row of days), cell (a day's cell), day (the day button).
     */
    ui?: UiOverrides<RangeCalendarPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): This week, This
     * month, Copy the range, Clear. False leaves the browser's own menu.
     * Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the calendar's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { months: 1, weekdayFormat: "short", ui: undefined, menu: true },
)

const emit = defineEmits<{
  /** The range picked; undefined when the menu's Clear empties it. */
  (e: "update:modelValue", value: DateRange | undefined, change: RangeChange): void
}>()

const text = useLabels<RangeCalendarLabels>("rangeCalendar", CALENDAR_LABELS, () => props.labels)

function toReka(range: DateRange | undefined): RekaRange {
  const r = normalizeRange(range)
  return { start: parseIsoDay(r?.start), end: parseIsoDay(r?.end) }
}

const draft = shallowRef<RekaRange>(toReka(props.modelValue))
watch(
  () => [props.modelValue?.start, props.modelValue?.end],
  () => {
    draft.value = toReka(props.modelValue)
  },
)

const time = useTimeConfig()
const placeholder = shallowRef<DateValue>(draft.value.start ?? today(time.value.timeZone))

function onUpdate(v: RekaRange | null) {
  draft.value = v ?? { start: undefined, end: undefined }
  if (v?.start && v.end) emit("update:modelValue", { start: v.start.toString(), end: v.end.toString() }, { via: "pick" })
}

const committed = computed(() => normalizeRange(props.modelValue))

/** Whether a day may sit inside a reshaped range. */
function allowed(iso: string): boolean {
  const day = parseIsoDay(iso)
  if (!day) return false
  if (minValue.value && day.compare(minValue.value) < 0) return false
  if (maxValue.value && day.compare(maxValue.value) > 0) return false
  return !(props.isDisabled?.(iso) ?? false)
}

function reshape(anchor: string, moving: string): DateRange | null {
  return reshapeRange(anchor, moving, {
    allowed,
    unavailable: props.isDateUnavailable,
    maximumDays: props.maximumDays,
  })
}

const root = ref<HTMLElement | null>(null)

/*
 * Press-and-drag, the way a phone selects text. A press on either end of the
 * range drags that end; a press anywhere else starts a new range that follows
 * the pointer. A mouse or pen drags at once. A finger has to hold still for
 * HOLD_TO_DRAG_MS first, so an ordinary swipe still scrolls the page; after that the
 * page stops scrolling and the finger selects. A press that never moves stays
 * an ordinary click for reka.
 */

/** The day the range pivots around while the pointer moves. */
let anchor: string | null = null
let pointerId = -1
let armed = false
let held = false
let dragged = false
let swallowClick = false
let lastDay = ""
let startX = 0
let startY = 0
let holdTimer: ReturnType<typeof setTimeout> | undefined
const dragging = ref(false)

function cellAt(x: number, y: number): HTMLElement | null {
  // The calendar's own document: inside a frame (LpFrame, an iframe) the global one is another page.
  const hit = (root.value?.ownerDocument ?? document).elementFromPoint(x, y)
  const cell = hit?.closest<HTMLElement>("[data-reka-calendar-cell-trigger]")
  if (!cell || !root.value?.contains(cell)) return null
  if (cell.hasAttribute("data-outside-view") || cell.hasAttribute("data-disabled")) return null
  return cell
}

function reset() {
  if (holdTimer) clearTimeout(holdTimer)
  holdTimer = undefined
  anchor = null
  armed = false
  held = false
  dragged = false
  dragging.value = false
}

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0) return
  const cell = (e.target as Element | null)?.closest<HTMLElement>("[data-reka-calendar-cell-trigger]")
  const day = cell?.dataset.value
  if (!cell || !day || cell.hasAttribute("data-disabled") || cell.hasAttribute("data-unavailable")) return
  reset()
  const range = committed.value
  const onEdge = !!range && (day === range.start || day === range.end)
  anchor = onEdge && range ? (day === range.start ? range.end : range.start) : day
  pointerId = e.pointerId
  lastDay = day
  startX = e.clientX
  startY = e.clientY
  // A finger on an end drags at once: the end cells don't pan the page
  // (touch-none), so there is no swipe to tell it apart from.
  if (e.pointerType !== "touch" || onEdge) {
    armed = true
    return
  }
  holdTimer = setTimeout(() => {
    holdTimer = undefined
    armed = true
    held = true
    dragging.value = true
    draft.value = toReka({ start: day, end: day })
    navigator.vibrate?.(8)
  }, HOLD_TO_DRAG_MS)
}

function onPointerMove(e: PointerEvent) {
  if (anchor === null || e.pointerId !== pointerId) return
  if (!armed) {
    // Moved before the hold landed: that is a scroll, not a selection.
    if (Math.hypot(e.clientX - startX, e.clientY - startY) > TOUCH_SLOP) reset()
    return
  }
  const day = cellAt(e.clientX, e.clientY)?.dataset.value
  if (!day || day === lastDay) return
  const next = reshape(anchor, day)
  if (!next) return
  lastDay = day
  if (!dragged) {
    dragged = true
    dragging.value = true
    // Capture keeps the drag alive past the grid's edge. A pointer the browser
    // no longer tracks cannot be captured, and the drag works without it.
    try {
      root.value?.setPointerCapture(e.pointerId)
    } catch {}
  }
  draft.value = toReka(next)
}

function onPointerUp(e: PointerEvent) {
  if (anchor === null || e.pointerId !== pointerId) return
  const finished = dragged || held
  if (root.value?.hasPointerCapture(e.pointerId)) root.value.releasePointerCapture(e.pointerId)
  reset()
  if (!finished || e.type === "pointercancel") {
    if (finished) draft.value = toReka(props.modelValue)
    return
  }
  // The click that follows would read as "start a new range"; it is swallowed.
  swallowClick = true
  setTimeout(() => (swallowClick = false), 0)
  const { start, end } = draft.value
  if (start && end) emit("update:modelValue", { start: start.toString(), end: end.toString() }, { via: "drag" })
}

function onClickCapture(e: MouseEvent) {
  if (!swallowClick) return
  swallowClick = false
  e.stopPropagation()
  e.preventDefault()
}

// Once a hold has turned a finger into a selection, the page must not scroll
// under it. Only a non-passive touchmove can say so mid-gesture.
function onTouchMove(e: TouchEvent) {
  if (armed && anchor !== null) e.preventDefault()
}
function onContextMenu(e: MouseEvent) {
  // A finger held to start a drag: the long press is the drag's, not a menu's.
  if (held || dragging.value) return e.preventDefault()
  menuHost.onContextMenu(e)
}

const locale = useLocale(() => props.locale)
function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  const l = m.labels.value
  const rules = { min: props.min, max: props.max, isDisabled: props.isDisabled, isDateUnavailable: props.isDateUnavailable, maximumDays: props.maximumDays }
  const set = (range: DateRange | undefined) => range && emit("update:modelValue", range, { via: "menu" })
  // Today's week or month, under the same rules as a range picked by hand.
  const around = (label: string, icon: string, of: (iso: string) => DateRange | undefined): ContextMenuItemDef => {
    const range = of(todayIso(time.value.timeZone))
    const allowed = range && allowedRange(range, rules)
    return { label, icon, disabled: !allowed || sameRange(allowed, committed.value), onSelect: () => set(allowed) }
  }
  const shown = committed.value ? formatRange(committed.value, locale.value) : ""
  return [
    around(l.thisWeek, "lucide:calendar-range", weekOf),
    around(l.thisMonth, "lucide:calendar", monthOf),
    { ...m.copyItem(shown), disabled: !shown, separatorBefore: true },
    m.clearItem(() => emit("update:modelValue", undefined, { via: "menu" }), !committed.value),
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu) ? target : null
  },
  (m) => joinMenus(menuFor(m), props.menuItems),
)
onMounted(() => root.value?.addEventListener("touchmove", onTouchMove, { passive: false }))
onBeforeUnmount(() => {
  root.value?.removeEventListener("touchmove", onTouchMove)
  reset()
})

const STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

function onKeydownCapture(e: KeyboardEvent) {
  const step = STEP[e.key]
  const range = committed.value
  if (!e.shiftKey || step === undefined || !range) return
  const day = (e.target as HTMLElement | null)?.dataset?.value
  if (!day || (day !== range.start && day !== range.end)) return
  const moved = parseIsoDay(day)?.add({ days: step }).toString()
  if (!moved) return
  e.preventDefault()
  e.stopPropagation()
  const other = day === range.start ? range.end : range.start
  const next = reshape(other, moved)
  if (!next) return
  placeholder.value = parseIsoDay(moved) ?? placeholder.value
  emit("update:modelValue", next, { via: "keyboard" })
  void nextTick(() => root.value?.querySelector<HTMLElement>(`[data-value="${moved}"]:not([data-outside-view])`)?.focus())
}

const minValue = computed(() => parseIsoDay(props.min))
const maxValue = computed(() => parseIsoDay(props.max))
const disabledFor = (date: DateValue) => props.isDisabled?.(date.toString()) ?? false
const unavailableFor = (date: DateValue) => props.isDateUnavailable?.(date.toString()) ?? false

const ui = useUi<RangeCalendarPart>(
  "rangeCalendar",
  () => ({
    root: CALENDAR_FRAME,
    header: "mb-2 flex items-center justify-between gap-2",
    nav: CALENDAR_NAV,
    heading: "text-sm font-semibold text-ink",
    months: "flex gap-4",
    grid: "border-collapse select-none",
    weekdays: "mb-1 flex",
    weekday: "w-9 text-center text-[11px] font-medium text-muted",
    week: "flex",
    cell: "py-0.5",
    day:
      "flex h-8 w-9 items-center justify-center rounded-control text-sm text-ink outline-none lp-state hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-ring data-[outside-view]:text-muted/40 data-[today]:font-semibold data-[today]:not-data-[selected]:text-brand data-[selected]:rounded-none data-[selected]:bg-brand-soft data-[highlighted]:rounded-none data-[highlighted]:bg-brand-soft/60 data-[selection-start]:rounded-l-control data-[highlighted-start]:rounded-l-control data-[selection-end]:rounded-r-control data-[highlighted-end]:rounded-r-control data-[selection-start]:bg-brand data-[selection-start]:font-semibold data-[selection-start]:text-ink-inverse data-[selection-end]:bg-brand data-[selection-end]:font-semibold data-[selection-end]:text-ink-inverse data-[outside-view]:data-[selected]:bg-transparent data-[outside-view]:data-[highlighted]:bg-transparent data-[disabled]:pointer-events-none data-[disabled]:opacity-35 data-[unavailable]:pointer-events-none data-[unavailable]:line-through data-[unavailable]:opacity-35 data-[selection-start]:cursor-grab data-[selection-end]:cursor-grab data-[selection-start]:touch-none data-[selection-end]:touch-none [-webkit-touch-callout:none] in-data-[dragging]:cursor-grabbing",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <RangeCalendarRoot
    v-slot="{ weekDays, grid }"
    :ref="(c) => (root = (c as { $el?: HTMLElement } | null)?.$el ?? null)"
    v-model:placeholder="placeholder"
    :model-value="draft"
    :min-value="minValue"
    :max-value="maxValue"
    :is-date-disabled="disabledFor"
    :is-date-unavailable="unavailableFor"
    :number-of-months="months"
    :maximum-days="maximumDays"
    :locale="locale"
    :weekday-format="weekdayFormat"
    :week-starts-on="weekStartsOn ?? time.weekStart"
    prevent-deselect
    paged-navigation
    fixed-weeks
    :class="rootClass"
    data-lp-range-calendar
    data-part="root"
    v-bind="rest"
    :data-dragging="dragging || undefined"
    @update:model-value="onUpdate"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @click.capture="onClickCapture"
    @contextmenu="onContextMenu"
    @keydown.capture="onKeydownCapture"
  >
    <RangeCalendarHeader :class="ui.header" data-part="header">
      <RangeCalendarPrev :class="ui.nav" data-part="nav" :aria-label="text.previous">
        <LpIcon name="lucide:chevron-left" :size="16" />
      </RangeCalendarPrev>
      <RangeCalendarHeading :class="ui.heading" data-part="heading" />
      <RangeCalendarNext :class="ui.nav" data-part="nav" :aria-label="text.next">
        <LpIcon name="lucide:chevron-right" :size="16" />
      </RangeCalendarNext>
    </RangeCalendarHeader>

    <div :class="ui.months" data-part="months">
      <RangeCalendarGrid
        v-for="month in grid"
        :key="month.value.toString()"
        :class="ui.grid" data-part="grid"
      >
        <RangeCalendarGridHead>
          <RangeCalendarGridRow :class="ui.weekdays" data-part="weekdays">
            <RangeCalendarHeadCell
              v-for="day in weekDays"
              :key="day"
              :class="ui.weekday" data-part="weekday"
            >
              {{ day }}
            </RangeCalendarHeadCell>
          </RangeCalendarGridRow>
        </RangeCalendarGridHead>
        <RangeCalendarGridBody>
          <RangeCalendarGridRow v-for="(weekDates, i) in month.rows" :key="`w-${i}`" :class="ui.week" data-part="week">
            <RangeCalendarCell
              v-for="weekDate in weekDates"
              :key="weekDate.toString()"
              :date="weekDate"
              :class="ui.cell" data-part="cell"
            >
              <!-- Inside the range the pill joins its neighbours (no gap, no
                   rounding); the two ends keep the solid brand pill. The
                   preview while picking is lighter: with maximumDays reka
                   highlights the whole reachable window, not the range. -->
              <RangeCalendarCellTrigger
                :day="weekDate"
                :month="month.value"
                :class="ui.day" data-part="day"
              />
            </RangeCalendarCell>
          </RangeCalendarGridRow>
        </RangeCalendarGridBody>
      </RangeCalendarGrid>
    </div>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </RangeCalendarRoot>
</template>
