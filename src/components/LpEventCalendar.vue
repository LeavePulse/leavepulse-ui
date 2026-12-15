<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The event calendar's parts, for its `ui` prop, `lpConfig({ ui: { eventCalendar } })` and `[data-part]` CSS. */
export type EventCalendarPart = "root" | "header" | "title" | "today" | "nav" | "grid" | "weekday" | "day" | "dayNumber" | "event" | "more"

/** One entry on an LpEventCalendar. */
export interface CalendarEvent {
  id: string | number
  title: string
  start: Date | string | number
  /** Inclusive last day, for an event over several days. */
  end?: Date | string | number
  /** success, warning, danger, brand, neutral, or any of the kit's aliases. */
  tone?: string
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
 */
import { CALENDAR_LABELS, CALENDAR_NAV } from "./calendar"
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
    /**
     * Classes per part: root, header (the month bar), title, today (its Today
     * button), nav (the previous / next buttons), grid (the month), weekday
     * (a column heading), day (a cell), dayNumber (its date button), event,
     * more (the "+N more" button).
     */
    ui?: UiOverrides<EventCalendarPart>
  }>(),
  { maxPerDay: 3 },
)
const month = defineModel<Date>("month", { default: () => new Date() })
const emit = defineEmits<{ (e: "select", event: CalendarEvent): void; (e: "select-day", day: Date): void }>()
const labels = useLabels<EventCalendarLabels>(
  "eventCalendar",
  { ...CALENDAR_LABELS, today: "Today", more: "+{n} more", events: "{n} events" },
  () => props.labels,
)
const locale = useLocale()

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
/* A day as local midnight. A bare "2026-03-10" is the app's calendar day, not
   UTC midnight: read by Date it landed on the 9th anywhere west of UTC. */
const startOfDay = (v: Date | string | number) => {
  const iso = typeof v === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : null
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]))
  const d = new Date(v)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}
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
const title = computed(() => new Intl.DateTimeFormat(locale.value, { month: "long", year: "numeric" }).format(month.value))
const longDate = (d: Date) => new Intl.DateTimeFormat(locale.value, { dateStyle: "full" }).format(d)
/* Today moves at midnight with a page left open. */
const now = useNow()
const today = computed(() => dayKey(new Date(now.value)))
/* Which way the month moved, for the slide. */
const direction = ref<1 | -1>(1)
const monthKey = computed(() => `${month.value.getFullYear()}-${month.value.getMonth()}`)
watch(month, (now, before) => {
  if (before) direction.value = now >= before ? 1 : -1
})
const shift = (n: number) => (month.value = new Date(month.value.getFullYear(), month.value.getMonth() + n, 1))

/* ── keyboard: the days are one tab stop, the arrows walk them ──
   ← → a day, ↑ ↓ a week, Home End the week's ends, PageUp PageDown a month;
   walking off the month turns it. Enter picks the day (select-day). */
const focusDay = ref<Date>(new Date(month.value.getFullYear(), month.value.getMonth(), Math.min(new Date().getDate(), 28)))
watch(monthKey, () => {
  if (focusDay.value.getMonth() !== month.value.getMonth() || focusDay.value.getFullYear() !== month.value.getFullYear())
    focusDay.value = new Date(month.value.getFullYear(), month.value.getMonth(), Math.min(focusDay.value.getDate(), 28))
})
const grid = ref<HTMLElement | null>(null)
function moveFocus(next: Date) {
  focusDay.value = next
  if (next.getMonth() !== month.value.getMonth() || next.getFullYear() !== month.value.getFullYear()) month.value = new Date(next.getFullYear(), next.getMonth(), 1)
  // A new month mounts after the old one has slid out: wait for its day to exist, frame by frame.
  const key = dayKey(next)
  let tries = 0
  const land = () => {
    const btn = grid.value?.querySelector<HTMLElement>(`[data-day="${key}"] [data-day-button]`)
    if (btn && grid.value?.isConnected) btn.focus()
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
    PageDown: () => new Date(day.getFullYear(), day.getMonth() + 1, Math.min(day.getDate(), 28)),
    PageUp: () => new Date(day.getFullYear(), day.getMonth() - 1, Math.min(day.getDate(), 28)),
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
      <button type="button" :class="ui.nav" data-part="nav" :aria-label="labels.previous" @click="shift(-1)"><LpIcon name="lucide:chevron-left" :size="16" class="rtl:-scale-x-100" /></button>
      <button type="button" :class="ui.nav" data-part="nav" :aria-label="labels.next" @click="shift(1)"><LpIcon name="lucide:chevron-right" :size="16" class="rtl:-scale-x-100" /></button>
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
    <div :key="monthKey" ref="grid" :class="ui.grid" data-part="grid">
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
