<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The calendar's parts, for its `ui` prop, `lpConfig({ ui: { calendar } })` and `[data-part]` CSS. */
export type CalendarPart = "root" | "header" | "nav" | "heading" | "months" | "grid" | "weekdays" | "weekday" | "week" | "cell" | "day"
</script>

<script setup lang="ts">
/*
 * Inline month calendar (reka Calendar). The kit-facing model is an ISO date
 * STRING ("YYYY-MM-DD"), not reka's DateValue — we convert at the boundary so
 * callers never touch @internationalized/date. Single-date selection; min/max
 * bounds and an isDisabled predicate (also taking ISO strings). Themed via
 * tokens, with the brand pill marking the selected day.
 *
 * It takes the same core props as LpRangeCalendar (unavailable days, several
 * months, locale, labels), so switching a form between one day and a range
 * changes the component, not what can be said to it.
 */
import { type DateValue, parseDate, today } from "@internationalized/date"
import {
  CalendarCell,
  CalendarCellTrigger,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHead,
  CalendarGridRow,
  CalendarHeadCell,
  CalendarHeader,
  CalendarHeading,
  CalendarNext,
  CalendarPrev,
  CalendarRoot,
} from "reka-ui"
import { computed, shallowRef } from "vue"
import LpIcon from "./LpIcon.vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { CALENDAR_FRAME, CALENDAR_LABELS, CALENDAR_NAV, type CalendarLabels } from "./calendar"
import { dayAllowed, dayFromText, formatDay, todayIso } from "./dateRange"
import { useLocale } from "../composables/useLocale"
import { useTimeConfig } from "../composables/useTimeConfig"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

const props = withDefaults(
  defineProps<{
    /** Selected date as "YYYY-MM-DD" (v-model). */
    modelValue?: string
    /** Earliest selectable date, "YYYY-MM-DD". */
    min?: string
    /** Latest selectable date, "YYYY-MM-DD". */
    max?: string
    /** Predicate to disable specific days; receives the ISO string. */
    isDisabled?: (iso: string) => boolean
    /** Days shown struck through and not pickable (booked, sold out), as on LpRangeCalendar. */
    isDateUnavailable?: (iso: string) => boolean
    /** Months shown side by side. */
    months?: number
    /** Locale of the heading and weekdays; defaults to lpConfig's `time.locale`, reka's ConfigProvider, then the browser. */
    locale?: string
    weekdayFormat?: "narrow" | "short" | "long"
    /** First column of the grid: 0 Sunday … 6 Saturday. Defaults to lpConfig's `time.weekStart`, else Sunday. */
    weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6
    labels?: Partial<CalendarLabels>
    /**
     * Class overrides per part: root (the card), header (the month row), nav (the
     * previous and next buttons), heading (the month name), months (the row of
     * month grids), grid (one month), weekdays (the weekday row), weekday (one
     * weekday name), week (one row of days), cell (a day's cell), day (the day button).
     */
    ui?: UiOverrides<CalendarPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): Today, Copy the
     * day (written out, and as ISO 8601), Paste date, Clear. False leaves the
     * browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the calendar's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { months: 1, weekdayFormat: "short", ui: undefined, menu: true },
)

const emit = defineEmits<{
  (e: "update:modelValue", value: string | undefined): void
}>()

// ISO string ⇄ reka DateValue. parseDate throws on junk, so guard.
function toDate(iso?: string): DateValue | undefined {
  if (!iso) return undefined
  try {
    return parseDate(iso)
  } catch {
    return undefined
  }
}

const value = computed<DateValue | undefined>(() => toDate(props.modelValue))
const minValue = computed(() => toDate(props.min))
const maxValue = computed(() => toDate(props.max))
/*
 * The month in view is reka's own state, bound two-way. Handed in one-way it
 * was a computed of the value, so reka's month buttons wrote into nothing.
 * reka itself moves the view to a value set from outside (a preset, a reset).
 */
const time = useTimeConfig()
const placeholder = shallowRef<DateValue>(value.value ?? today(time.value.timeZone))

const text = useLabels<CalendarLabels>("calendar", CALENDAR_LABELS, () => props.labels)

function onUpdate(v: DateValue | undefined) {
  emit("update:modelValue", v?.toString())
}

function disabledFor(date: DateValue): boolean {
  return props.isDisabled?.(date.toString()) ?? false
}

const locale = useLocale(() => props.locale)
function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  const now = todayIso(time.value.timeZone)
  const pick = (iso: string | null) => iso && dayAllowed(iso, props) && emit("update:modelValue", iso)
  return m.dayItems({
    shown: props.modelValue ? formatDay(props.modelValue, locale.value) : "",
    iso: props.modelValue,
    today: () => pick(now),
    todayDisabled: props.modelValue === now || !dayAllowed(now, props),
    paste: (text) => pick(dayFromText(text)),
    clear: () => emit("update:modelValue", undefined),
  })
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu) ? target : null
  },
  (m) => joinMenus(menuFor(m), props.menuItems),
)

function unavailableFor(date: DateValue): boolean {
  return props.isDateUnavailable?.(date.toString()) ?? false
}

// The calendar draws its own card frame, which has to give way when it is placed inside a popover that already has one.
const ui = useUi<CalendarPart>(
  "calendar",
  () => ({
    root: CALENDAR_FRAME,
    header: "mb-2 flex items-center justify-between gap-2",
    nav: CALENDAR_NAV,
    heading: "text-sm font-semibold text-ink",
    months: "flex gap-4",
    grid: "w-full border-collapse select-none",
    weekdays: "mb-1 flex",
    weekday: "w-9 text-center text-[11px] font-medium text-muted",
    week: "flex",
    cell: "p-0.5",
    day:
      "flex size-8 items-center justify-center rounded-control text-sm text-ink outline-none lp-press hover:bg-surface-soft active:scale-90 motion-reduce:active:scale-100 focus-visible:ring-2 focus-visible:ring-ring data-[outside-view]:text-muted/40 data-[today]:font-semibold data-[today]:not-data-[selected]:text-brand data-[selected]:bg-brand data-[selected]:font-semibold data-[selected]:text-ink-inverse data-[selected]:hover:bg-brand-hover data-[disabled]:pointer-events-none data-[disabled]:opacity-35 data-[unavailable]:pointer-events-none data-[unavailable]:line-through data-[unavailable]:opacity-35",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <CalendarRoot
    v-slot="{ weekDays, grid }"
    :model-value="value"
    :min-value="minValue"
    :max-value="maxValue"
    v-model:placeholder="placeholder"
    :weekday-format="weekdayFormat"
    :week-starts-on="weekStartsOn ?? time.weekStart"
    :is-date-disabled="disabledFor"
    :is-date-unavailable="unavailableFor"
    :number-of-months="months"
    :locale="locale"
    paged-navigation
    fixed-weeks
    :class="rootClass"
    data-lp-calendar
    data-part="root"
    v-bind="rest"
    @update:model-value="onUpdate"
    @contextmenu="menuHost.onContextMenu"
  >
    <CalendarHeader :class="ui.header" data-part="header">
      <CalendarPrev :class="ui.nav" data-part="nav" :aria-label="text.previous">
        <LpIcon name="lucide:chevron-left" :size="16" />
      </CalendarPrev>
      <CalendarHeading :class="ui.heading" data-part="heading" />
      <CalendarNext :class="ui.nav" data-part="nav" :aria-label="text.next">
        <LpIcon name="lucide:chevron-right" :size="16" />
      </CalendarNext>
    </CalendarHeader>

    <div :class="ui.months" data-part="months">
      <CalendarGrid
        v-for="month in grid"
        :key="month.value.toString()"
        :class="ui.grid" data-part="grid"
      >
        <CalendarGridHead>
          <CalendarGridRow :class="ui.weekdays" data-part="weekdays">
            <CalendarHeadCell
              v-for="day in weekDays"
              :key="day"
              :class="ui.weekday" data-part="weekday"
            >
              {{ day }}
            </CalendarHeadCell>
          </CalendarGridRow>
        </CalendarGridHead>
        <CalendarGridBody>
          <CalendarGridRow
            v-for="(weekDates, i) in month.rows"
            :key="`w-${i}`"
            :class="ui.week" data-part="week"
          >
            <CalendarCell
              v-for="weekDate in weekDates"
              :key="weekDate.toString()"
              :date="weekDate"
              :class="ui.cell" data-part="cell"
            >
              <CalendarCellTrigger
                :day="weekDate"
                :month="month.value"
                :class="ui.day" data-part="day"
              />
            </CalendarCell>
          </CalendarGridRow>
        </CalendarGridBody>
      </CalendarGrid>
    </div>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </CalendarRoot>
</template>
