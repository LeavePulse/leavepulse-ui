import { reactive } from "vue"
import { LpInsight } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Insight",
  description:
    "A conclusion with the action it calls for, where a figure alone leaves the reader to work it out: \"2 h 10 min short of this week's norm\" over \"Best window: today from 20:00\", with \"Remind in DM\" on the right.\n\n- `tone` colours the icon chip only (the brand stays for primary actions elsewhere).\n- One action at most (`action` + `@action`, `busy` while it runs); a second one is a menu or a link in `detail`.\n- `surface`: `card` (default), `inset` inside a card, `plain`.\n- A changed `title` rolls over, so an insight that recomputes reads as updated; `loading` pulses the lines in place.\n\nThe kit gives the shape; the finding and its wording are the app's.",
  components: { LpInsight },
  state: () => {
    const s = reactive({
      busy: false,
      short: 130,
      remind() {
        s.busy = true
        setTimeout(() => {
          s.busy = false
          s.short = Math.max(0, s.short - 40)
        }, 900)
      },
    })
    return s
  },
  template: `<div class="flex w-full max-w-2xl flex-col gap-3">
  <LpInsight
    icon="lucide:clock-alert"
    tone="warning"
    :title="short ? Math.floor(short / 60) + ' h ' + (short % 60) + ' min short of this week\\'s norm' : 'The norm is met this week'"
    detail="Best window: today from 20:00, his usual time"
    action="Remind in DM"
    action-icon="lucide:send"
    :busy="busy"
    @action="remind"
  />
  <LpInsight icon="lucide:moon" tone="danger" title="03:00 to 07:00 nobody is on shift" detail="4 people have a free prime time then" action="Call to shift" />
  <LpInsight icon="lucide:trending-up" tone="success" title="Average rating up 0.3 this month" detail="Most praised: speed of the first answer" surface="inset" />
</div>`,
  thumb: `<div class="w-80"><LpInsight icon="lucide:clock-alert" tone="warning" title="2 h 10 min short" detail="Best: today from 20:00" action="Remind" /></div>`,
} satisfies EntryDef
