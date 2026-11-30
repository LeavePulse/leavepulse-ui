import { reactive } from "vue"
import { LpFormField, LpIcon, LpDateRangePicker, LpRangeCalendar } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "DateRangePicker",
  description:
    "Date range field with a popover (reka RangeCalendar).\n\n- Model: `{ start, end }` of ISO days, both inclusive.\n- Presets on the side: Today, Last 7/30 days, this and last month, or your own `{ label, range }`. A preset outside min/max is clipped to it, or disabled when nothing of it is left.\n- Months: two where there is room, one on a phone.\n- Dragging: like selecting text on a phone, a range can be pressed out by dragging across the days (a finger holds for a moment first, so a swipe still scrolls), and either end of a finished range can be grabbed and pulled.\n- Keyboard: Shift+arrows move the focused end.\n- The popover stays open after a pick, so the ends can still be adjusted before clicking away. `time` adds a time to each end (\"YYYY-MM-DDTHH:mm\"): two time fields under the calendar, the start defaulting to 00:00 and the end to 23:59, kept when the days change. For log and metric queries, ban windows.",
  components: { LpDateRangePicker, LpRangeCalendar, LpFormField, LpIcon },
  state: () => reactive({ range: undefined, inline: { start: "2026-06-08", end: "2026-06-14" } }),
  template: `<div class="flex flex-wrap items-start gap-6">
  <div class="flex w-72 flex-col gap-2">
    <LpFormField label="Report period" hint="Inclusive on both ends">
      <LpDateRangePicker v-model="range" clearable />
    </LpFormField>
    <p class="text-xs text-muted">value: {{ range ? range.start + " .. " + range.end : "none" }}</p>
  </div>
  <LpRangeCalendar v-model="inline" />
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-2">
  <div class="flex h-9 items-center gap-2 rounded-control border border-line bg-surface px-3 text-sm text-ink">
    <LpIcon name="lucide:calendar" :size="15" class="text-muted" />
    Jun {{ tFrom }}, 2026 – Jun {{ tTo }}, 2026
  </div>
  <div class="grid grid-cols-7 gap-y-0.5 text-center text-xs text-ink">
    <span v-for="n in 14" :key="n" class="py-1 transition-colors duration-300" :class="n + 4 === tFrom ? 'rounded-l-pill bg-brand text-ink-inverse' : n + 4 === tTo ? 'rounded-r-pill bg-brand text-ink-inverse' : n + 4 > tFrom && n + 4 < tTo ? 'bg-brand-soft text-brand' : ''">{{ n + 4 }}</span>
  </div>
</div>`,
  thumbLoop: { every: 1800, frames: [{ tFrom: 8, tTo: 14 }, { tFrom: 6, tTo: 10 }, { tFrom: 11, tTo: 17 }] },
} satisfies EntryDef
