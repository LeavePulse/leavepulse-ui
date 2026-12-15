<script setup lang="ts">
/*
 * LpEventCalendar's week: seven day columns, either over the hours of the
 * day (timed events placed by their start and end, side by side where they
 * overlap, whole-day ones in a strip above) or over `lanes` (one row per
 * lane, events in the cell of their day and lane). With `movable` events
 * are dragged to another slot, day or lane (useDragDrop); the calendar
 * reports where they landed and the app moves them.
 */
import { computed, nextTick, onMounted, ref, watch } from "vue"
import { useDragDrop } from "../composables/useDragDrop"
import { useLocale } from "../composables/useLocale"
import { useNow } from "../composables/useNow"
import { intlHourCycle, useTimeConfig } from "../composables/useTimeConfig"
import { addDays, allDayOn, dayKey, eventSpan, isAllDay, layoutDay, startOfDay } from "./eventCalendar"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import type { CalendarEvent, CalendarLane, CalendarMove, EventCalendarLabels, EventCalendarPart } from "./LpEventCalendar.vue"
import { toneLook } from "./tone"

const props = defineProps<{
  days: Date[]
  events: CalendarEvent[]
  lanes?: CalendarLane[]
  hours: [number, number]
  hourHeight: number
  movable: boolean
  maxPerCell: number
  focusKey: string
  todayKey: string
  labels: EventCalendarLabels
  ui: Record<EventCalendarPart, string>
  eventMenu?: (event: CalendarEvent) => ContextMenuItemDef[]
  dayMenu?: (day: Date) => ContextMenuItemDef[]
  longDate: (day: Date) => string
}>()

const emit = defineEmits<{
  (e: "select", event: CalendarEvent): void
  (e: "select-day", day: Date): void
  (e: "move", move: CalendarMove): void
  (e: "day-keydown", event: KeyboardEvent, day: Date): void
}>()

const locale = useLocale()
const time = useTimeConfig()
const SLOT = 30
const fromMin = computed(() => Math.max(0, Math.min(23, Math.floor(props.hours[0]))) * 60)
const toMin = computed(() => Math.max(fromMin.value / 60 + 1, Math.min(24, Math.ceil(props.hours[1]))) * 60)
const hourRows = computed(() => Array.from({ length: (toMin.value - fromMin.value) / 60 }, (_, i) => fromMin.value / 60 + i))
const slots = computed(() => Array.from({ length: (toMin.value - fromMin.value) / SLOT }, (_, i) => fromMin.value + i * SLOT))
const px = (minutes: number) => ((minutes - fromMin.value) / 60) * props.hourHeight

const hourText = (hour: number) =>
  new Intl.DateTimeFormat(locale.value, { hour: "numeric", ...intlHourCycle(time.value.hourCycle) }).format(new Date(2000, 0, 1, hour))
const clock = (d: Date) =>
  new Intl.DateTimeFormat(locale.value, { hour: "numeric", minute: "2-digit", ...intlHourCycle(time.value.hourCycle) }).format(d)
const weekday = (d: Date) => new Intl.DateTimeFormat(locale.value, { weekday: "short" }).format(d)

const placed = computed(() => props.days.map((day) => layoutDay(props.events, day).filter((p) => p.to > fromMin.value && p.from < toMin.value)))
const allDay = computed(() => props.days.map((day) => allDayOn(props.events, day)))
const hasAllDay = computed(() => allDay.value.some((list) => list.length))
const countOn = (i: number) => allDay.value[i]!.length + placed.value[i]!.length

/* In lanes: the events of one day and lane (an event without a lane is in none). */
const inCell = (day: Date, lane: CalendarLane) =>
  props.events.filter((event) => {
    if (event.lane !== lane.id) return false
    const key = startOfDay(day).getTime()
    return startOfDay(event.start).getTime() <= key && startOfDay(isAllDay(event) ? (event.end ?? event.start) : eventSpan(event).end.getTime() - 1).getTime() >= key
  })

const now = useNow(true, { nextIn: (t: number) => 60_000 - (t % 60_000) })
const nowMinutes = computed(() => {
  const d = new Date(now.value)
  return d.getHours() * 60 + d.getMinutes()
})

/* The hours scroll; they open at eight, or earlier when the week has something before then. */
const body = ref<HTMLElement | null>(null)
function scrollToStart() {
  const earliest = Math.min(8 * 60, ...placed.value.flat().map((p) => p.from))
  if (body.value) body.value.scrollTop = Math.max(0, px(Math.max(fromMin.value, earliest)) - 8)
}
onMounted(() => void nextTick(scrollToStart))
watch(() => dayKey(props.days[0]!), () => void nextTick(scrollToStart))

/* ── dragging to another slot, day or lane ── */
const root = ref<HTMLElement | null>(null)
const byId = computed(() => new Map(props.events.map((event) => [String(event.id), event])))
const dnd = useDragDrop<CalendarEvent, string>({
  root,
  enabled: () => props.movable,
  item: (raw) => byId.value.get(raw),
  onDrop: (event, zone) => {
    const [day, where] = zone.split("|") as [string, string]
    const [y, m, d] = day.split("-").map(Number) as [number, number, number]
    const target = new Date(y, m, d)
    if (where === "all" || props.lanes) {
      const lane = props.lanes?.find((l) => String(l.id) === where)
      const span = isAllDay(event)
        ? Math.round((startOfDay(event.end ?? event.start).getTime() - startOfDay(event.start).getTime()) / 86_400_000)
        : 0
      if (isAllDay(event) || where === "all") {
        emit("move", { event, start: target, end: span ? addDays(target, span) : undefined, lane: lane?.id, allDay: true })
        return
      }
      const { start, end } = eventSpan(event)
      const shift = target.getTime() - startOfDay(start).getTime()
      emit("move", { event, start: new Date(start.getTime() + shift), end: new Date(end.getTime() + shift), lane: lane?.id })
      return
    }
    const minutes = Number(where)
    const start = new Date(y, m, d, 0, minutes)
    const length = isAllDay(event) ? 60 * 60_000 : eventSpan(event).end.getTime() - eventSpan(event).start.getTime()
    emit("move", { event, start, end: new Date(start.getTime() + length) })
  },
})
const dragging = computed(() => dnd.dragging.value !== null)

function onEventKey(event: KeyboardEvent, ev: CalendarEvent) {
  if (event.key !== "Enter" && event.key !== " ") return
  event.preventDefault()
  emit("select", ev)
}
const chip = (ev: CalendarEvent) => toneLook(ev.tone, "brand").chip
const focusable = (day: Date) => (dayKey(day) === props.focusKey ? 0 : -1)
</script>

<template>
  <div ref="root" class="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]" :data-dragging="dragging || undefined" data-part="grid" data-lp-week>
    <div :class="ui.weekday" />
    <div
      v-for="day in days"
      :key="dayKey(day)"
      :class="[ui.weekday, 'flex flex-col items-center gap-0.5 border-s']"
      data-part="weekday"
      :data-day="dayKey(day)"
    >
      <span aria-hidden="true">{{ weekday(day) }}</span>
      <LpContextMenu :items="dayMenu ? dayMenu(day) : []" :title="longDate(day)">
        <button
          type="button"
          :tabindex="focusable(day)"
          data-day-button
          data-part="dayNumber"
          :class="[ui.dayNumber, 'mx-auto', dayKey(day) === todayKey ? 'bg-brand font-semibold text-ink-inverse' : 'text-ink hover:bg-ink/[0.06]']"
          :aria-label="`${longDate(day)}${countOn(days.indexOf(day)) ? `, ${labels.events.replace('{n}', String(countOn(days.indexOf(day))))}` : ''}`"
          @click="emit('select-day', day)"
          @keydown="emit('day-keydown', $event, day)"
        >{{ day.getDate() }}</button>
      </LpContextMenu>
    </div>

    <template v-if="hasAllDay && !lanes">
      <div :class="ui.gutter" data-part="gutter">{{ labels.allDay }}</div>
      <div
        v-for="(day, i) in days"
        :key="`all-${dayKey(day)}`"
        :class="[ui.cell, 'min-h-8']"
        :data-drop-zone="`${dayKey(day)}|all`"
        data-part="cell"
      >
        <LpContextMenu v-for="ev in allDay[i]" :key="ev.id" :items="eventMenu ? eventMenu(ev) : []" :title="ev.title">
          <div
            role="button"
            :tabindex="focusable(day)"
            :class="[ui.event, chip(ev)]"
            :title="ev.title"
            :data-drag-key="movable ? String(ev.id) : undefined"
            data-part="event"
            @click="emit('select', ev)"
            @keydown="onEventKey($event, ev)"
          >{{ ev.title }}</div>
        </LpContextMenu>
      </div>
    </template>

    <template v-if="lanes">
      <template v-for="lane in lanes" :key="lane.id">
        <div :class="[ui.lane]" data-part="lane" :data-lane="lane.id">
          <LpIcon v-if="lane.icon" :name="lane.icon" :size="14" class="shrink-0 text-muted" />
          <span class="min-w-0 break-words">{{ lane.label }}</span>
        </div>
        <div
          v-for="day in days"
          :key="`${lane.id}-${dayKey(day)}`"
          :class="[ui.cell, 'min-h-14', dayKey(day) === todayKey ? 'bg-brand/[0.03]' : '']"
          :data-drop-zone="`${dayKey(day)}|${lane.id}`"
          data-part="cell"
        >
          <LpContextMenu v-for="ev in inCell(day, lane).slice(0, maxPerCell)" :key="ev.id" :items="eventMenu ? eventMenu(ev) : []" :title="ev.title">
            <div
              role="button"
              :tabindex="focusable(day)"
              :class="[ui.event, chip(ev)]"
              :title="ev.title"
              :data-drag-key="movable ? String(ev.id) : undefined"
              data-part="event"
              @click="emit('select', ev)"
              @keydown="onEventKey($event, ev)"
            >
              <span v-if="!isAllDay(ev)" class="me-1 tabular-nums opacity-75">{{ clock(eventSpan(ev).start) }}</span>{{ ev.title }}
            </div>
          </LpContextMenu>
          <button
            v-if="inCell(day, lane).length > maxPerCell"
            type="button"
            :tabindex="focusable(day)"
            :class="ui.more"
            data-part="more"
            @click="emit('select-day', day)"
          >{{ labels.more.replace("{n}", String(inCell(day, lane).length - maxPerCell)) }}</button>
        </div>
      </template>
    </template>

    <div v-else ref="body" class="col-span-8 grid max-h-[32rem] grid-cols-subgrid overflow-y-auto" data-lp-week-hours>
      <div class="relative" :style="{ height: `${hourRows.length * hourHeight}px` }" aria-hidden="true">
        <div v-for="hour in hourRows" :key="hour" :class="ui.hour" :style="{ top: `${px(hour * 60)}px` }" data-part="hour">
          {{ hour === fromMin / 60 ? "" : hourText(hour) }}
        </div>
      </div>
      <div
        v-for="(day, i) in days"
        :key="`h-${dayKey(day)}`"
        class="relative border-s border-line"
        :class="dayKey(day) === todayKey ? 'bg-brand/[0.03]' : ''"
        :style="{ height: `${hourRows.length * hourHeight}px` }"
        :data-day="dayKey(day)"
      >
        <div
          v-for="slot in slots"
          :key="slot"
          class="border-line data-[drop-over]:bg-brand/10"
          :class="slot % 60 === 0 && slot !== fromMin ? 'border-t' : ''"
          :style="{ height: `${hourHeight / 2}px` }"
          :data-drop-zone="`${dayKey(day)}|${slot}`"
        />
        <LpContextMenu v-for="p in placed[i]" :key="p.event.id" :items="eventMenu ? eventMenu(p.event) : []" :title="p.event.title">
          <div
            role="button"
            :tabindex="focusable(day)"
            :class="[ui.event, chip(p.event), 'absolute flex flex-col overflow-hidden whitespace-normal', dragging ? 'pointer-events-none' : '']"
            :style="{
              top: `${px(Math.max(p.from, fromMin)) + 1}px`,
              height: `${Math.max(20, px(Math.min(p.to, toMin)) - px(Math.max(p.from, fromMin)) - 2)}px`,
              insetInlineStart: `calc(${(p.column / p.columns) * 100}% + 2px)`,
              width: `calc(${100 / p.columns}% - 4px)`,
            }"
            :title="`${p.event.title}, ${clock(eventSpan(p.event).start)}–${clock(eventSpan(p.event).end)}`"
            :data-drag-key="movable ? String(p.event.id) : undefined"
            data-part="event"
            @click="emit('select', p.event)"
            @keydown="onEventKey($event, p.event)"
          >
            <span class="truncate">{{ p.event.title }}</span>
            <span class="truncate tabular-nums opacity-75">{{ clock(eventSpan(p.event).start) }}–{{ clock(eventSpan(p.event).end) }}</span>
          </div>
        </LpContextMenu>
        <div
          v-if="dayKey(day) === todayKey && nowMinutes >= fromMin && nowMinutes <= toMin"
          :class="ui.now"
          :style="{ top: `${px(nowMinutes)}px` }"
          data-part="now"
          aria-hidden="true"
        />
      </div>
    </div>
  </div>
</template>
