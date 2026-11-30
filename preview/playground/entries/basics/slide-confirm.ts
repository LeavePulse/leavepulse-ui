import { reactive } from "vue"
import { LpSlideConfirm } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Slide confirm",
  description:
    "Slide to confirm: the knob has to be carried the length of the track before anything happens, for an action a click undersells (wipe a server, send a payout). Let go early and it slides back; a tap nudges it the way it goes. At the end it emits `confirm` and runs `action` with a spinner in the knob: a failure slides back and becomes an error toast (or `error`), success shows `done` for `resetAfter` ms (0 keeps it). It is a slider to the keyboard: arrows step a quarter, End confirms, Home/Escape go back. Follows the reading direction. `tone`, `size` (sm/md), `icon`.",
  components: { LpSlideConfirm },
  state: () =>
    reactive({
      sent: 0,
      wipe: () => new Promise((resolve) => setTimeout(resolve, 1200)),
      fail: () => new Promise((_, reject) => setTimeout(() => reject(new Error("The server refused")), 900)),
    }),
  template: `<div class="flex max-w-80 flex-col gap-4">
  <LpSlideConfirm tone="danger" :action="wipe" @done="sent++">Slide to wipe the server</LpSlideConfirm>
  <LpSlideConfirm tone="brand" size="sm" icon="lucide:send" @done="sent++">Slide to send $120</LpSlideConfirm>
  <LpSlideConfirm tone="warning" :action="fail">Slide to fail</LpSlideConfirm>
  <LpSlideConfirm disabled>Disabled</LpSlideConfirm>
  <span class="text-xs text-muted">Confirmed {{ sent }} times</span>
</div>`,
  thumb: `<div class="w-64">
  <LpSlideConfirm tone="danger">Slide to wipe</LpSlideConfirm>
</div>`,
} satisfies EntryDef
