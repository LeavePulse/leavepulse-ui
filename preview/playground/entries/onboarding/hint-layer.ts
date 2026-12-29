import { reactive } from "vue"
import { LpButton, LpHintLayer } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "HintLayer",
  description:
    "Quiet \"new\" dots over `v-hint` controls: something changed here, or the user just gained access to it. Nothing pops up by itself; the note opens when the pointer or focus reaches the control, and `read` fires when the user dismisses it or simply uses the control. At most `limit` dots show at once, most important first. The app decides what counts as new from the registry's `seen` and `used` events.",
  components: { LpHintLayer, LpButton },
  stage: "none",
  state: () =>
    reactive({
      fresh: ["demo.activity", "demo.remind"],
      notes: {
        "demo.activity": { title: "Activity column", text: "Weekly quota progress for each person." },
        "demo.remind": { title: "Remind everyone", text: "Messages everyone who has not set their hours." },
      },
    }),
  template: `<div class="flex flex-col items-start gap-3">
  <div class="flex flex-wrap gap-3">
    <LpButton v-hint="'demo.activity'" variant="outline" size="sm">Activity</LpButton>
    <LpButton v-hint="'demo.remind'" variant="outline" size="sm">Remind everyone</LpButton>
  </div>
  <LpButton size="sm" variant="ghost" @click="fresh = ['demo.activity', 'demo.remind']">Mark as new again</LpButton>
  <LpHintLayer :fresh="fresh" :notes="notes" @read="(id) => fresh = fresh.filter((x) => x !== id)" />
</div>`,
  thumb: `<div class="flex flex-col items-start gap-2">
  <span class="relative inline-flex">
    <LpButton variant="outline" size="sm">Activity</LpButton>
    <span class="absolute -right-1 -top-1 size-2 rounded-full bg-brand ring-2 ring-surface" />
  </span>
  <div class="w-60 rounded-card border border-line bg-surface-overlay p-3 text-sm text-ink shadow-panel">
    <p class="m-0 flex items-center gap-2 font-medium"><span class="rounded-full bg-brand/15 px-1.5 text-[11px] text-brand">New</span>Activity column</p>
    <p class="m-0 mt-1 text-xs text-muted">Weekly quota progress for each person.</p>
    <div class="mt-2 flex justify-end"><LpButton size="xs" variant="ghost">Got it</LpButton></div>
  </div>
</div>`,
} satisfies EntryDef
