import { reactive } from "vue"
import { LpQuestion } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Question",
  description:
    "A question that waits for one answer: an assistant that has to know before it goes on, an approval, a step of a setup.\n\n- A press on an option is the answer, with no button after it. `suggested` makes one stand out, `badge` tags it.\n- `custom` adds an answer in words (Ctrl+Enter sends, Escape goes back); with no options it is the only way.\n- Answered, it folds to one line with the answer, a `status` under it and a way to change it. `beforeChange` can ask first, and refuse.\n- `busy` spins on the option pressed, `error` says it was not taken.\n- `v-model:open` folds one that waits its turn, so of a list one is read at a time.\n- `number-keys` answers with 1 to 9 and draws the key on each option.\n- `layout=\"inline\"` puts the options in a row, for a chat; `surface` is `card`, `inset` or `plain`.",
  components: { LpQuestion },
  state: () => {
    const s = reactive({
      keep: null as string | null,
      status: "",
      busy: false,
      day: null as string | null,
      name: null as string | null,
      terms: [
        { value: "14", label: "14 days", description: "Takes 6 GB. Older ones cannot be brought back." },
        { value: "30", label: "30 days", description: "Takes 13 GB, enough for a month's report.", suggested: true, badge: "Suggested" },
        { value: "all", label: "Keep them all" },
      ],
      days: [{ value: "today", label: "Today", suggested: true }, { value: "tomorrow", label: "Tomorrow" }, { value: "monday", label: "On Monday" }],
      send() {
        s.busy = true
        s.status = ""
        setTimeout(() => ((s.busy = false), (s.status = "Sent"), setTimeout(() => (s.status = "Read just now"), 1600)), 900)
      },
    })
    return s
  },
  template: `<div class="flex w-full max-w-xl flex-col gap-6">
  <LpQuestion v-model="keep" title="How long should backups be kept?" description="They are made every night. The disk has 40 GB left." :options="terms" custom number-keys :busy="busy" :status="status" @answer="send">
    <template #header>Asked by the backup job, 12 minutes ago</template>
  </LpQuestion>
  <LpQuestion v-model="day" title="When shall I move the meeting to?" :options="days" layout="inline" surface="plain" custom />
  <LpQuestion v-model="name" title="What should the new section be called?" custom surface="inset" />
</div>`,
  thumbState: false,
  thumb: `<div class="flex w-52 flex-col gap-1.5 text-xs"><span class="text-sm font-semibold text-ink">Keep backups for?</span><span class="rounded-control bg-surface-soft px-3 py-1.5">14 days</span><span class="rounded-control bg-brand px-3 py-1.5 text-ink-inverse">30 days</span></div>`,
} satisfies EntryDef
