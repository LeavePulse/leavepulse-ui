import { reactive } from "vue"
import { LpEventCalendar, LpSegmented } from "../../../../src"
import type { EntryDef } from "../shared"

const hour = (days: number, h: number, m = 0) => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, h, m)
}
const at = (day: number) => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), day)
}

export default {
  name: "Event calendar",
  description:
    "A month with what is planned in it: scheduled restarts, backups, wipes, events. LpCalendar picks a date; this shows a month of them.\n\n- Events (`title`, `start`, an inclusive `end` for several days, `tone`) sit in their days; past `max-per-day` a \"+N more\" selects the day.\n- `select` with an event, `select-day` with a Date; arrows change the month, Today comes back; `v-model:month`.\n- Weeks start on the locale's first day. A grid to a screen reader, each day named by its date and how many events it holds.\n- `view=\"week\"`: the days as columns over the hours (`hours`, `hour-height`), timed events placed by start and end and side by side where they overlap, whole-day ones (a bare date, or `allDay`) in a strip on top, a line at the current time. With `lanes` the rows are lanes instead (a team, a room), each event in the cell of its day and `lane`.\n- `movable`: drag an event to another slot, day or lane; `move` says where (`start`, `end`, `lane`) and the app moves it.",
  components: { LpEventCalendar, LpSegmented },
  state: () =>
    reactive({
      month: new Date(),
      view: "month",
      lanes: [
        { id: "events", label: "Events team", icon: "lucide:party-popper" },
        { id: "mods", label: "Moderators", icon: "lucide:shield" },
        { id: "ops", label: "Operations", icon: "lucide:server" },
      ],
      move(this: void, list: Array<Record<string, unknown>>, m: { event: { id: unknown }; start: Date; end?: Date; lane?: unknown; allDay?: boolean }) {
        const e = list.find((x) => x.id === m.event.id)
        if (!e) return
        e.start = m.start
        e.end = m.end
        if (m.lane !== undefined) e.lane = m.lane
        if (m.allDay) e.allDay = true
      },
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
        { id: 9, title: "Standup", start: hour(0, 9), end: hour(0, 9, 30), tone: "brand", lane: "mods" },
        { id: 10, title: "Raid night", start: hour(1, 20), end: hour(1, 22), tone: "success", lane: "events" },
        { id: 11, title: "Review", start: hour(0, 9, 15), end: hour(0, 11), tone: "warning", lane: "ops" },
        { id: 12, title: "Deploy", start: hour(2, 14), end: hour(2, 15), lane: "ops" },
      ],
    }),
  template: `<div class="flex w-[44rem] max-w-full flex-col gap-2">
  <LpSegmented v-model="view" :options="[{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }, { value: 'lanes', label: 'Week by lane' }]" class="self-start" />
  <LpEventCalendar
    v-model:month="month"
    :view="view === 'month' ? 'month' : 'week'"
    :lanes="view === 'lanes' ? lanes : undefined"
    :hours="[7, 23]"
    movable
    :events="events"
    @select="(e) => picked = e.title"
    @select-day="(d) => picked = d.toDateString()"
    @move="(m) => { move(events, m); picked = m.event.title + ' moved to ' + m.start.toLocaleString() }"
  />
  <p class="text-xs text-muted">{{ picked || 'Click an event or a day.' }}</p>
</div>`,
  thumbState: false,
  thumb: `<div class="grid w-56 grid-cols-7 gap-px overflow-hidden rounded-control border border-line bg-line text-[9px]">
  <div v-for="d in 21" :key="d" class="flex h-7 flex-col bg-surface-raised p-0.5"><span class="text-muted">{{ d }}</span><span v-if="[3, 8, 12, 13, 14, 20].includes(d)" class="h-1.5 rounded-sm" :class="d === 8 ? 'bg-danger' : d >= 12 && d <= 14 ? 'bg-action' : 'bg-brand'" /></div>
</div>`,
} satisfies EntryDef
