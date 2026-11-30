import { reactive } from "vue"
import { LpCalendar, LpDatePicker, LpIcon } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Calendar · DatePicker",
  description:
    "Inline month calendar and a field with a popover date picker (reka Calendar and @internationalized/date).\n\n- Model: an ISO \"YYYY-MM-DD\" string.\n- Limits: min/max bounds, an isDisabled predicate and `is-date-unavailable` for struck-through days (weekends below).\n- Same core props as the range pair: `months`, `locale`, `labels` (month buttons, scope \"calendar\").\n- Presets: the picker adds `presets`, `true` for Today / Tomorrow / In a week or your own `{ label, date }` list; a preset that falls on a day the rules forbid is disabled.\n- The picker's placeholder and Done button come from `labels` (scope \"datePicker\").\n- Today is tinted; the selection is a brand pill.",
  components: { LpCalendar, LpDatePicker, LpIcon },
  state: () =>
    reactive({
      date: "2026-06-18",
      picked: "",
      moment: "",
      workday: (iso: string) => [0, 6].includes(new Date(`${iso}T00:00`).getDay()),
      sprint: [
        { label: "Sprint start", date: () => "2026-06-01" },
        { label: "Demo day", date: () => "2026-06-12" },
      ],
    }),
  template: `<div class="flex flex-wrap items-start gap-6">
  <LpCalendar v-model="date" min="2026-06-01" :is-date-unavailable="workday" />
  <LpCalendar v-model="date" :months="2" locale="de-DE" :labels="{ previous: 'Zurück', next: 'Weiter' }" />
  <div class="flex w-64 flex-col gap-2">
    <LpDatePicker v-model="picked" clearable presets placeholder="Select a date" />
    <p class="text-xs text-muted">ISO value: {{ picked || "—" }}</p>
    <LpDatePicker v-model="moment" time clearable presets :labels="{ placeholder: 'Date and time' }" />
    <p class="text-xs text-muted">with time: {{ moment || "—" }}</p>
    <LpDatePicker v-model="picked" :presets="sprint" :is-date-unavailable="workday" locale="fr-FR" />
    <p class="text-xs text-muted">own presets, French, weekends unavailable</p>
  </div>
</div>`,
  thumb: `<div class="w-64 rounded-card border border-line bg-surface-raised p-2 text-center text-xs">
  <div class="mb-1 flex items-center justify-between px-1">
    <LpIcon name="lucide:chevron-left" :size="14" class="text-muted" />
    <span class="text-sm font-medium text-ink">June 2026</span>
    <LpIcon name="lucide:chevron-right" :size="14" class="text-muted" />
  </div>
  <div class="grid grid-cols-7 gap-0.5 text-muted">
    <span v-for="d in ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']" :key="d" class="py-0.5">{{ d }}</span>
  </div>
  <div class="grid grid-cols-7 gap-0.5 text-ink">
    <span v-for="n in 21" :key="n" class="rounded-pill py-1 transition-colors duration-300" :class="n + 7 === tDay ? 'bg-brand font-medium text-ink-inverse' : n + 7 === 16 ? 'bg-surface-soft' : ''">{{ n + 7 }}</span>
  </div>
</div>`,
  thumbLoop: { every: 1600, frames: [{ tDay: 18 }, { tDay: 23 }, { tDay: 12 }] },
} satisfies EntryDef
