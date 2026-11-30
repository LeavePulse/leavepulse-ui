import { reactive } from "vue"
import { LpPullToRefresh } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "PullToRefresh",
  description:
    "Pull a list down from its top to load what is new, on a phone above all. Switch the preview to a phone width (or open it on one) to pull.\n\n- A finger pulling down while the list is at its top draws the indicator down with growing resistance; let go past `threshold` (72px) and `refresh()` runs with a spinner, then the list settles back. Short of it, it springs back with nothing done.\n- A mouse does not pull: on a fine pointer a small refresh button sits at the top instead (`button`), which the keyboard reaches too.\n- The page's own pull-to-reload is held off inside it, so one pull is one refresh.",
  components: { LpPullToRefresh },
  state: () => {
    const s = reactive({
      rows: Array.from({ length: 12 }, (_, i) => `Event ${12 - i}`),
      next: 13,
      refresh: () =>
        new Promise<void>((done) =>
          setTimeout(() => {
            s.rows.unshift(`Event ${s.next++}`, `Event ${s.next++}`)
            done()
          }, 900),
        ),
    })
    return s
  },
  template: `<LpPullToRefresh :refresh="refresh" class="h-80 w-80 rounded-card border border-line bg-surface">
  <ul class="flex flex-col">
    <li v-for="row in rows" :key="row" class="border-b border-line px-4 py-3 text-sm">{{ row }}</li>
  </ul>
</LpPullToRefresh>`,
  thumb: `<div class="flex w-48 flex-col items-center gap-2"><span class="grid size-8 place-items-center rounded-full border border-line bg-surface-raised">↓</span><div class="h-3 w-full rounded bg-surface-raised" /><div class="h-3 w-full rounded bg-surface-raised" /></div>`,
  thumbState: false,
} satisfies EntryDef
