<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The event calendar's parts, for its `ui` prop, `lpConfig({ ui: { eventCalendar } })` and `[data-part]` CSS. */
export type EventCalendarPart = "root" | "header" | "title" | "today" | "nav" | "grid" | "weekday" | "day" | "dayNumber" | "event" | "more" | "gutter" | "hour" | "lane" | "cell" | "now"

/** One entry on an LpEventCalendar. */
export interface CalendarEvent {
  id: string | number
  title: string
  start: Date | string | number
  /** Inclusive last day, for an event over several days. */
  end?: Date | string | number
  /** success, warning, danger, brand, neutral, or any of the kit's aliases. */
  tone?: string
  /**
   * A whole-day event. Without it, an event whose `start` is a bare date
   * ("2026-03-10") is whole-day and any other has a time: in the week's hours
   * it is placed from `start` to `end` (an hour when there is no `end`).
   */
  allDay?: boolean
  /** The lane it belongs to, in a week with `lanes`. */
  lane?: string | number
}

/** One row of a week with lanes: a team, a room, a branch. */
export interface CalendarLane {
  id: string | number
  label: string
  /** Iconify name before the label. */
  icon?: string
}

/** Where a dragged event landed (`move`): the app moves it, the calendar shows what it is given. */
export interface CalendarMove {
  event: CalendarEvent
  /** The new start: a day for a whole-day event, a moment for a timed one (the slot it was dropped on). */
  start: Date
  /** The new end, keeping the event's length; none for a one-day whole-day event. */
  end?: Date
  /** The lane it was dropped in, in a week with `lanes`. */
  lane?: string | number
  /** Dropped among the whole-day events: it is whole-day now. */
  allDay?: boolean
}

/** Wording of LpEventCalendar. */
export type EventCalendarLabels = {
  previous: string
  next: string
  today: string
  /** A day's overflow: `{n}` more. */
  more: string
  /** Said after a day's date when it holds events: `{n}` of them. */
  events: string
  /** The week view's back button. */
  previousWeek: string
  /** The week view's forward button. */
  nextWeek: string
  /** The row of whole-day events above the week's hours. */
  allDay: string
}
</script>

<script setup lang="ts">
/*
 * A month with what is planned in it: scheduled restarts, backups, wipes,
 * events, maintenance. LpCalendar picks a date; this shows a month of them.
 *
 *   <LpEventCalendar v-model:month="month" :events="schedule" @select="open" @select-day="plan" />
 *
 * - Weeks start on lpConfig's `time.weekStart`, else the locale's first day;
 *   days outside the month are dimmed.
 *   Each day shows up to `maxPerDay` events in their tone, then "+N more"
 *   (which selects the day).
 * - `select` with an event, `select-day` with a Date. Arrows in the header
 *   change the month; Today comes back. `v-model:month` is any date in it.
 * - Each day is a button named by its date and how many events it holds; the
 *   days are one tab stop, walked with the arrows (a week with ↑ ↓, the
 *   week's ends with Home End, a month with PageUp PageDown).
 * - A new month slides in from the side it came from. `eventMenu(event)` and
 *   `dayMenu(day)` give events and days a right-click menu of the app's.
 * - `view="week"` shows the week `v-model:month` is in: the days as columns
 *   over the hours (`hours`, `hourHeight`), timed events placed by start and
 *   end and side by side where they overlap, whole-day ones in a strip on
 *   top, a line at the current time. With `lanes` the rows are the lanes
 *   instead (a branch, a room), each event in the cell of its day and `lane`.
 *   The arrows then move by a week.
 * - `movable` lets events be dragged to another slot, day or lane (week view);
 *   `move` says where one landed and the app moves it. Dragging is a
 *   shortcut: offer the same move in `eventMenu` for the keyboard.
 */
import { CALENDAR_LABELS, CALENDAR_NAV } from "./calendar"
import { addDays, dayKey, startOfDay, weekOf } from "./eventCalendar"
import EventWeekGrid from "./EventWeekGrid.vue"
import { computed, nextTick, ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { useTimeConfig } from "../composables/useTimeConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useNow } from "../composables/useNow"
import { nodeWindow } from "../composables/realm"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import { toneLook } from "./tone"

const props = withDefaults(
  defineProps<{
    events: CalendarEvent[]
    maxPerDay?: number
    labels?: Partial<EventCalendarLabels>
    eventMenu?: (event: CalendarEvent) => ContextMenuItemDef[]
    dayMenu?: (day: Date) => ContextMenuItemDef[]
    /** `month` (default) or `week`: the days as columns over the hours, or over `lanes`. */
    view?: "month" | "week"
    /** Week view: rows of lanes instead of hours, events placed by their `lane`. */
    lanes?: CalendarLane[]
    /** Week view: the hours shown, from and to (0..24). The rest of the day is not drawn. */
    hours?: [number, number]
    /** Week view: px per hour, 32..120. */
    hourHeight?: number
    /** Week view: events can be dragged to another slot, day or lane; `move` reports where. */
    movable?: boolean
    /**
     * Classes per part: root, header (the month bar), title, today (its Today
     * button), nav (the previous / next buttons), grid (the month or week),
     * weekday (a column heading), day (a cell), dayNumber (its date button),
     * event, more (the "+N more" button); in the week: gutter (the whole-day
     * row's label), hour (an hour's label), lane (a lane's label), cell (a
     * day's cell in a lane or the whole-day row), now (the current time's line).
     */
    ui?: UiOverrides<EventCalendarPart>
  }>(),
  { maxPerDay: 3, view: "month", hours: () => [0, 24], hourHeight: 48, movable: false },
)
const month = defineModel<Date>("month", { default: () => new Date() })
const emit = defineEmits<{
  (e: "select", event: CalendarEvent): void
  (e: "select-day", day: Date): void
  /** A dragged event landed somewhere new (`movable`). */
  (e: "move", move: CalendarMove): void
}>()
const labels = useLabels<EventCalendarLabels>(
  "eventCalendar",
  { ...CALENDAR_LABELS, today: "Today", more: "+{n} more", events: "{n} events", previousWeek: "Previous week", nextWeek: "Next week", allDay: "All day" },
  () => props.labels,
)
const locale = useLocale()

const time = useTimeConfig()
const firstDay = computed(() => {
  if (time.value.weekStart !== undefined) return time.value.weekStart
  try {
    const info = (new Intl.Locale(locale.value ?? "en") as unknown as { weekInfo?: { firstDay: number }; getWeekInfo?: () => { firstDay: number } })
    const fd = info.getWeekInfo?.().firstDay ?? info.weekInfo?.firstDay ?? 1
    return fd % 7
  } catch {
    return 1
  }
})
const weeks = computed(() => {
  const m = month.value
  const first = new Date(m.getFullYear(), m.getMonth(), 1)
  const offset = (first.getDay() - firstDay.value + 7) % 7
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset)
  const out: Date[][] = []
  for (let w = 0; w < 6; w++) {
    const week = Array.from({ length: 7 }, (_, d) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d))
    if (w > 3 && week[0]!.getMonth() !== m.getMonth()) break
    out.push(week)
  }
  return out
})
const byDay = computed(() => {
  const map = new Map<string, CalendarEvent[]>()
  for (const e of props.events) {
    const s = startOfDay(e.start)
    const end = startOfDay(e.end ?? e.start)
    for (let d = s; d <= end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const k = dayKey(d)
      const list = map.get(k)
      if (list) list.push(e)
      else map.set(k, [e])
    }
  }
  return map
})
const weekdays = computed(() => weeks.value[0]!.map((d) => new Intl.DateTimeFormat(locale.value, { weekday: "short" }).format(d)))
const week = computed(() => (props.view === "week" ? weekOf(month.value, firstDay.value) : []))
const weekView = computed(() => props.view === "week")
const title = computed(() => {
  if (!weekView.value) return new Intl.DateTimeFormat(locale.value, { month: "long", year: "numeric" }).format(month.value)
  const format = new Intl.DateTimeFormat(locale.value, { day: "numeric", month: "short", year: "numeric" })
  return format.formatRange(week.value[0]!, week.value[6]!)
})
const longDate = (d: Date) => new Intl.DateTimeFormat(locale.value, { dateStyle: "full" }).format(d)
/* Today moves at midnight with a page left open. */
const now = useNow()
const today = computed(() => dayKey(new Date(now.value)))
/* Which way the month moved, for the slide. */
const direction = ref<1 | -1>(1)
const monthKey = computed(() => (weekView.value ? `w-${dayKey(week.value[0]!)}` : `${month.value.getFullYear()}-${month.value.getMonth()}`))
watch(month, (now, before) => {
  if (before) direction.value = now >= before ? 1 : -1
})
const shift = (n: number) =>
  (month.value = weekView.value ? addDays(month.value, n * 7) : new Date(month.value.getFullYear(), month.value.getMonth() + n, 1))

/* ── keyboard: the days are one tab stop, the arrows walk them ──
   ← → a day, ↑ ↓ a week, Home End the week's ends, PageUp PageDown a month;
   walking off the month turns it. Enter picks the day (select-day). */
const focusDay = ref<Date>(new Date(month.value.getFullYear(), month.value.getMonth(), Math.min(new Date().getDate(), 28)))
const inView = (d: Date) =>
  weekView.value ? week.value.some((day) => dayKey(day) === dayKey(d)) : d.getMonth() === month.value.getMonth() && d.getFullYear() === month.value.getFullYear()
watch(monthKey, () => {
  if (inView(focusDay.value)) return
  if (weekView.value) focusDay.value = startOfDay(week.value[(focusDay.value.getDay() - firstDay.value + 7) % 7]!)
  else focusDay.value = new Date(month.value.getFullYear(), month.value.getMonth(), Math.min(focusDay.value.getDate(), 28))
}, { immediate: true })
const grid = ref<HTMLElement | null>(null)
const weekBox = ref<HTMLElement | null>(null)
function moveFocus(next: Date) {
  focusDay.value = next
  if (!inView(next)) month.value = weekView.value ? next : new Date(next.getFullYear(), next.getMonth(), 1)
  // A new month mounts after the old one has slid out: wait for its day to exist, frame by frame.
  const key = dayKey(next)
  let tries = 0
  const land = () => {
    const btn = grid.value?.querySelector<HTMLElement>(`[data-day="${key}"] [data-day-button]`) ?? weekBox.value?.querySelector<HTMLElement>(`[data-day="${key}"] [data-day-button]`)
    if (btn?.isConnected) btn.focus()
    else if (tries++ < 60) requestAnimationFrame(land)
  }
  void nextTick(land)
}
function onDayKeydown(event: KeyboardEvent, day: Date) {
  const el = event.currentTarget as HTMLElement
  const rtl = nodeWindow(el).getComputedStyle(el).direction === "rtl"
  const at = (n: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + n)
  const weekday = (day.getDay() - firstDay.value + 7) % 7
  const map: Record<string, () => Date> = {
    ArrowRight: () => at(rtl ? -1 : 1),
    ArrowLeft: () => at(rtl ? 1 : -1),
    ArrowDown: () => at(7),
    ArrowUp: () => at(-7),
    Home: () => at(-weekday),
    End: () => at(6 - weekday),
    PageDown: () => (weekView.value ? at(7) : new Date(day.getFullYear(), day.getMonth() + 1, Math.min(day.getDate(), 28))),
    PageUp: () => (weekView.value ? at(-7) : new Date(day.getFullYear(), day.getMonth() - 1, Math.min(day.getDate(), 28))),
  }
  const go = map[event.key]
  if (!go) return
  event.preventDefault()
  moveFocus(go())
}

const ui = useUi<EventCalendarPart>(
  "eventCalendar",
  () => ({
    root: "flex w-full flex-col overflow-hidden rounded-card border border-line bg-surface-raised",
    header: "flex items-center gap-2 border-b border-line px-3 py-2",
    title: "m-0 flex-1 text-sm font-semibold capitalize text-ink",
    today: "rounded-control px-2 py-1 text-xs text-muted outline-none hover:bg-ink/[0.06] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
    nav: CALENDAR_NAV,
    grid: "grid grid-cols-7",
    weekday: "border-b border-line px-2 py-1 text-[11px] font-medium uppercase text-muted",
    day: "flex min-h-24 flex-col gap-0.5 border-b border-e border-line p-1 [&:nth-child(7n)]:border-e-0",
    dayNumber: "grid size-6 place-items-center self-start rounded-full text-xs tabular-nums outline-none transition-colors duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-ring",
    event: "truncate rounded-[4px] px-1.5 py-0.5 text-start text-[11px] font-medium outline-none transition-[filter] duration-[var(--duration-fast)] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring",
    more: "rounded-[4px] px-1.5 text-start text-[11px] text-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
    gutter: "flex items-start justify-end border-b border-line px-2 py-1.5 text-end text-[11px] text-muted",
    hour: "absolute inset-x-0 -translate-y-1/2 px-2 text-end text-[11px] tabular-nums text-muted",
    lane: "flex items-start gap-1.5 border-b border-line px-2 py-2 text-xs font-medium text-ink",
    cell: "flex min-w-0 flex-col gap-0.5 border-b border-s border-line p-1 transition-colors duration-(--duration-fast) data-[drop-over]:bg-brand/10",
    now: "pointer-events-none absolute inset-x-0 z-[1] h-0.5 -translate-y-1/2 bg-danger before:absolute before:-start-1 before:top-1/2 before:size-2 before:-translate-y-1/2 before:rounded-full before:bg-danger",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-event-calendar data-part="root">
    <div :class="ui.header" data-part="header">
      <h3 :class="ui.title" aria-live="polite" data-part="title">{{ title }}</h3>
      <button type="button" :class="ui.today" data-part="today" @click="month = new Date()">{{ labels.today }}</button>
      <button type="button" :class="ui.nav" data-part="nav" :aria-label="weekView ? labels.previousWeek : labels.previous" @click="shift(-1)"><LpIcon name="lucide:chevron-left" :size="16" class="rtl:-scale-x-100" /></button>
      <button type="button" :class="ui.nav" data-part="nav" :aria-label="weekView ? labels.nextWeek : labels.next" @click="shift(1)"><LpIcon name="lucide:chevron-right" :size="16" class="rtl:-scale-x-100" /></button>
    </div>
    <div class="relative overflow-hidden">
    <!-- The new month comes in while the old one leaves over it (inert): Tab right after the change already reaches the new grid. -->
    <Transition
      :enter-from-class="direction > 0 ? 'opacity-0 translate-x-6' : 'opacity-0 -translate-x-6'"
      enter-active-class="transition-[opacity,translate] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      :leave-to-class="direction > 0 ? 'opacity-0 -translate-x-6' : 'opacity-0 translate-x-6'"
      leave-active-class="absolute inset-x-0 top-0 transition-[opacity,translate] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      @before-leave="(el) => (el as HTMLElement).setAttribute('inert', '')"
    >
    <div v-if="weekView" :key="monthKey" ref="weekBox">
      <EventWeekGrid
        :days="week"
        :events="events"
        :lanes="lanes"
        :hours="hours"
        :hour-height="Math.min(120, Math.max(32, hourHeight))"
        :movable="movable"
        :max-per-cell="maxPerDay"
        :focus-key="dayKey(focusDay)"
        :today-key="today"
        :labels="labels"
        :ui="ui"
        :event-menu="eventMenu"
        :day-menu="dayMenu"
        :long-date="longDate"
        @select="emit('select', $event)"
        @select-day="(day) => ((focusDay = day), emit('select-day', day))"
        @move="emit('move', $event)"
        @day-keydown="onDayKeydown"
      />
    </div>
    <div v-else :key="monthKey" ref="grid" :class="ui.grid" data-part="grid">
      <div class="contents" aria-hidden="true">
        <div v-for="w in weekdays" :key="w" :class="ui.weekday" data-part="weekday">{{ w }}</div>
      </div>
      <div v-for="(week, wi) in weeks" :key="wi" class="contents">
        <div
          v-for="day in week"
          :key="dayKey(day)"
          :class="[ui.day, day.getMonth() === month.getMonth() ? '' : 'bg-surface-soft/50']"
          data-part="day"
          :data-day="dayKey(day)"
        >
          <LpContextMenu :items="dayMenu ? dayMenu(day) : []" :title="longDate(day)">
          <button
            type="button"
            :tabindex="dayKey(day) === dayKey(focusDay) ? 0 : -1"
            data-day-button
            data-part="dayNumber"
            :class="[ui.dayNumber, dayKey(day) === today ? 'bg-brand font-semibold text-ink-inverse' : 'hover:bg-ink/[0.06]', day.getMonth() === month.getMonth() ? 'text-ink' : 'text-muted']"
            :aria-label="`${longDate(day)}${byDay.get(dayKey(day))?.length ? `, ${labels.events.replace('{n}', String(byDay.get(dayKey(day))!.length))}` : ''}`"
            @click="(focusDay = day), emit('select-day', day)"
            @keydown="onDayKeydown($event, day)"
          >{{ day.getDate() }}</button>
          </LpContextMenu>
          <LpContextMenu v-for="ev in (byDay.get(dayKey(day)) ?? []).slice(0, maxPerDay)" :key="ev.id" :items="eventMenu ? eventMenu(ev) : []" :title="ev.title">
          <!-- Events are Tab stops of the focused day only: the grid stays one stop, Tab from a day goes through its events. -->
          <button
            type="button"
            :tabindex="dayKey(day) === dayKey(focusDay) ? 0 : -1"
            :class="[ui.event, toneLook(ev.tone, 'brand').chip]"
            :title="ev.title"
            data-part="event"
            @click="emit('select', ev)"
          >{{ ev.title }}</button>
          </LpContextMenu>
          <button
            v-if="(byDay.get(dayKey(day))?.length ?? 0) > maxPerDay"
            type="button"
            :tabindex="dayKey(day) === dayKey(focusDay) ? 0 : -1"
            :class="ui.more"
            data-part="more"
            @click="emit('select-day', day)"
          >{{ labels.more.replace("{n}", String(byDay.get(dayKey(day))!.length - maxPerDay)) }}</button>
        </div>
      </div>
    </div>
    </Transition>
    </div>
  </div>
</template>
