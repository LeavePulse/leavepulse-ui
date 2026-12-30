import { reactive } from "vue"
import { LpButton, LpSegmented, LpSwitch, LpTimeLanes } from "../../../../src"
import type { EntryDef } from "../shared"

const MIN = 60_000
const HOUR = 60 * MIN
const now = Date.now()
const at = (min: number) => now + min * MIN
const day = new Date(now).setHours(0, 0, 0, 0)
const hour = (h: number) => day + h * HOUR

export default {
  name: "Time Lanes",
  description:
    "Rows on one time axis: what each machine, room or person is taken by, was, and will be.\n\n- The window: `from` and `to`, or `around` now and moving with it, or what the items take up. The marks are round times in the app's zone, as many as fit.\n- An item: `look` (`bar`, `line` for what is over, `plan` for what is expected, `blocked`), `tone`, `progress` (`\"time\"` fills by the clock). Without an `end` it is still going and grows.\n- Items that overlap stand one under another and the lane grows by them.\n- `v-model:active` lights the same item in a list beside it, both ways. `@select` makes items buttons, `href` and `to` links; arrows walk them.\n- `itemMenu` and `laneMenu` are the right-click menus of an item and of the rest of its lane; a long press and Shift+F10 open them too.\n- By its own width the names stand beside the lanes or over them.",
  components: { LpTimeLanes, LpSegmented, LpSwitch, LpButton },
  state: () =>
    reactive({
      active: null as string | null,
      picked: "",
      itemMenu(item: { label: string }) {
        return [{ label: "Move to another room", icon: "lucide:move", onSelect: () => (this.picked = `${item.label}, to be moved`) }, { label: "Cancel", icon: "lucide:x", danger: true, onSelect: () => (this.picked = `${item.label}, cancelled`) }]
      },
      laneMenu(lane: { label: string }) {
        return [{ label: "Book it", icon: "lucide:calendar-plus", onSelect: () => (this.picked = `${lane.label}, a new booking`) }]
      },
      compact: false,
      loading: false,
      around: [-50 * MIN, 40 * MIN],
      runners: [
        { id: "desk", label: "Desktop", note: "Full test run", tone: "success", items: [
          { id: "a", label: "Lint", start: at(-46), end: at(-41), look: "line", tone: "neutral" },
          { id: "b", label: "Sign-in tests", start: at(-27), end: at(-14), look: "line", tone: "danger", note: "2 of 214 failed" },
          { id: "c", label: "Full test run", start: at(-12), end: at(9), tone: "success", progress: "time" },
          { id: "d", label: "Settings window", start: at(10), end: at(22), look: "plan", tone: "neutral" },
        ] },
        { id: "mini", label: "Mini", note: "Building for Linux", tone: "success", items: [
          { id: "e", label: "Building for Linux", start: at(-6), tone: "success" },
          { id: "f", label: "Notes import", start: at(14), end: at(31), look: "plan", tone: "neutral" },
        ] },
        { id: "win", label: "Windows", note: "Free", items: [{ id: "g", label: "Windows build", start: at(-39), end: at(-25), look: "line", tone: "neutral" }] },
        { id: "note", label: "Laptop", note: "Taken by you", tone: "neutral", items: [{ id: "h", label: "Taken by you", start: at(-18), end: at(60), look: "blocked", tone: "neutral" }] },
      ],
      from: hour(8),
      to: hour(20),
      rooms: [
        { id: 1, label: "Aspen", note: "8 seats", items: [
          { id: "r1", label: "Weekly planning", start: hour(9), end: hour(10.5), tone: "brand" },
          { id: "r2", label: "Interview", start: hour(10), end: hour(11), tone: "warning", note: "Overlaps the planning" },
          { id: "r3", label: "Design review", start: hour(14), end: hour(15.5), tone: "brand" },
        ] },
        { id: 2, label: "Birch", note: "4 seats", items: [
          { id: "r4", label: "Call with a client", start: hour(11.5), end: hour(12.5), tone: "success" },
          { id: "r5", label: "Workshop", start: hour(13), end: hour(18), tone: "brand" },
        ] },
        { id: 3, label: "Cedar", note: "Under repair", items: [{ id: "r6", label: "Repair", start: hour(8), end: hour(20), look: "blocked", tone: "neutral" }] },
      ],
    }),
  template: `<div class="flex w-full max-w-4xl flex-col gap-10">
  <div class="flex flex-wrap items-center gap-6">
    <label class="flex items-center gap-2 text-sm text-muted"><LpSwitch v-model="compact" /> Compact</label>
    <label class="flex items-center gap-2 text-sm text-muted"><LpSwitch v-model="loading" /> Loading</label>
  </div>
  <LpTimeLanes v-model:active="active" label="Machines" :lanes="runners" :around="around" :density="compact ? 'compact' : 'comfortable'" :loading="loading" />
  <LpTimeLanes label="Rooms" :lanes="rooms" :from="from" :to="to" gridlines name-width="9rem" :density="compact ? 'compact' : 'comfortable'" :loading="loading" :item-menu="itemMenu" :lane-menu="laneMenu" @select="(item) => (picked = item.label)" />
  <p class="text-sm text-muted">Picked: {{ picked || "nothing yet" }}</p>
</div>`,
  thumbState: false,
  thumb: `<div class="flex w-56 flex-col gap-2">
  <div class="relative h-4 rounded-inner bg-surface-soft"><span class="absolute inset-y-0 left-[10%] w-[35%] rounded-inner bg-brand/40" /></div>
  <div class="relative h-4 rounded-inner bg-surface-soft"><span class="absolute inset-y-0 left-[38%] w-[45%] rounded-inner bg-action/40" /></div>
  <div class="relative h-4 rounded-inner bg-surface-soft"><span class="absolute inset-y-0 left-[5%] w-[22%] rounded-inner bg-accent/40" /></div>
</div>`,
} satisfies EntryDef
