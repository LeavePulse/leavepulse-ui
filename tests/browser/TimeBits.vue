<script setup lang="ts">
import { ref } from "vue"
import { LpDateRangePicker, LpEventCalendar, LpFormField, LpHeatmap, type CalendarEvent } from "../../src"

const month = ref(new Date(2026, 10, 1))
const events: CalendarEvent[] = [
  { id: 1, title: "Restart", start: new Date(2026, 10, 3), tone: "brand" },
  { id: 2, title: "Wipe", start: new Date(2026, 10, 3), tone: "danger" },
  { id: 3, title: "Backup", start: new Date(2026, 10, 3) },
  { id: 4, title: "Event", start: new Date(2026, 10, 3) },
  { id: 5, title: "Maintenance", start: new Date(2026, 10, 10), end: new Date(2026, 10, 11), tone: "warning" },
  { id: 6, title: "Wipe day", start: "2026-11-20", tone: "danger" },
]
const picked = ref("")
const range = ref<{ start: string; end: string }>()
</script>

<template>
  <div class="flex w-[44rem] flex-col gap-6 p-6">
    <LpHeatmap :rows="['Mon', 'Tue']" :columns="['00', '01', '02']" :values="[[0, 5, 10], [null, 2, 8]]" :format="(v) => `${v} players`" caption="Players by hour" />
    <LpEventCalendar v-model:month="month" :events="events" @select="(e) => (picked = e.title)" @select-day="(d) => (picked = `day ${d.getDate()}`)" />
    <p data-testid="picked">{{ picked }}</p>
    <LpFormField label="Window"><LpDateRangePicker v-model="range" time /></LpFormField>
    <p data-testid="range">{{ range ? `${range.start}|${range.end}` : "" }}</p>
  </div>
</template>
