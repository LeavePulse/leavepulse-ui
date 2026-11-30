import { reactive } from "vue"
import { LpEventCalendar } from "../../../../src"
import type { EntryDef } from "../shared"

const at = (day: number) => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), day)
}

export default {
  name: "Event calendar",
  description:
    "A month with what is planned in it: scheduled restarts, backups, wipes, events. LpCalendar picks a date; this shows a month of them.\n\n- Events (`title`, `start`, an inclusive `end` for several days, `tone`) sit in their days; past `max-per-day` a \"+N more\" selects the day.\n- `select` with an event, `select-day` with a Date; arrows change the month, Today comes back; `v-model:month`.\n- Weeks start on the locale's first day. A grid to a screen reader, each day named by its date and how many events it holds.",
  components: { LpEventCalendar },
  state: () =>
    reactive({
      month: new Date(),
      picked: "",
      events: [
        { id: 1, title: "Daily restart", start: at(3), tone: "brand" },
        { id: 2, title: "Backup", start: at(3) },
        { id: 3, title: "Map wipe", start: at(8), tone: "danger" },
        { id: 4, title: "Halloween event", start: at(12), end: at(15), tone: "success" },
        { id: 5, title: "Maintenance", start: at(20), tone: "warning" },
        { id: 6, title: "Daily restart", start: at(20), tone: "brand" },
        { id: 7, title: "Backup", start: at(20) },
        { id: 8, title: "Plugin update", start: at(20) },
      ],
    }),
  template: `<div class="flex w-[44rem] max-w-full flex-col gap-2">
  <LpEventCalendar v-model:month="month" :events="events" @select="(e) => picked = e.title" @select-day="(d) => picked = d.toDateString()" />
  <p class="text-xs text-muted">{{ picked || 'Click an event or a day.' }}</p>
</div>`,
  thumbState: false,
  thumb: `<div class="grid w-56 grid-cols-7 gap-px overflow-hidden rounded-control border border-line bg-line text-[9px]">
  <div v-for="d in 21" :key="d" class="flex h-7 flex-col bg-surface-raised p-0.5"><span class="text-muted">{{ d }}</span><span v-if="[3, 8, 12, 13, 14, 20].includes(d)" class="h-1.5 rounded-sm" :class="d === 8 ? 'bg-danger' : d >= 12 && d <= 14 ? 'bg-action' : 'bg-brand'" /></div>
</div>`,
} satisfies EntryDef
