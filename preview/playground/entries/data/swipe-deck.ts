import { reactive } from "vue"
import { LpBadge, LpButton, LpSwipeDeck } from "../../../../src"
import type { EntryDef } from "../shared"

const ALERTS = [
  { title: "Disk 91% on eu-db-2", tone: "danger", note: "Grew 4% in an hour" },
  { title: "Certificate expires in 6 days", tone: "warning", note: "api.leavepulse.io" },
  { title: "New login from Lisbon", tone: "brand", note: "Chrome on macOS" },
  { title: "Deploy #1214 slower than usual", tone: "neutral", note: "p95 +180ms" },
]

export default {
  name: "SwipeDeck",
  description:
    "One decision at a time from a stack of cards: triage alerts, review suggestions, sort an import.\n\n- Drag the top card: it leans with the pull and shows which side it is heading for; let go past a third of its width (or flick it) and it flies off, short of that it springs back. A finger scrolling the page up and down is left alone.\n- A sideways touchpad swipe over the deck pulls the top card the same way; the rest of that swipe is spent, so its momentum never throws the next card.\n- The buttons under the deck and ← → on the focused deck do the same.\n- `swipe(item, \"left\" | \"right\")` per card, `v-model` how many are done, `labels.left/right` name the sides, `#empty` when all are decided. A decided card is announced.",
  components: { LpSwipeDeck, LpBadge, LpButton },
  state: () => {
    const s = reactive({ done: 0, alerts: ALERTS, log: [] as string[], reset: () => { s.done = 0; s.log = [] } })
    return s
  },
  template: `<div class="flex flex-col items-center gap-3">
  <LpSwipeDeck v-model="done" :items="alerts" :item-label="(a) => a.title" :labels="{ left: 'Snooze', right: 'Handle' }" class="w-80" @swipe="(a, d) => log.unshift((d === 'right' ? '✓ ' : '⏸ ') + a.title)">
    <template #default="{ item }">
      <div class="flex h-44 flex-col justify-between p-5">
        <LpBadge :tone="item.tone" size="sm" class="self-start">{{ item.tone }}</LpBadge>
        <div>
          <p class="font-semibold text-ink">{{ item.title }}</p>
          <p class="mt-1 text-sm text-muted">{{ item.note }}</p>
        </div>
      </div>
    </template>
    <template #empty>
      <div class="flex flex-col items-center gap-2">Inbox zero <LpButton size="sm" variant="outline" @click="reset">Again</LpButton></div>
    </template>
  </LpSwipeDeck>
  <ul class="w-80 text-xs text-muted"><li v-for="(line, i) in log" :key="i">{{ line }}</li></ul>
</div>`,
  thumb: `<div class="flex flex-col items-center gap-2">
  <div class="relative h-28 w-44">
    <div class="absolute inset-x-3 top-3 h-24 rounded-card border border-line bg-surface-raised opacity-60" />
    <div class="absolute inset-0 h-24 translate-x-4 rotate-[8deg] rounded-card border border-line bg-surface-raised p-3 shadow-panel">
      <span class="absolute end-3 top-3 rotate-12 rounded-control border-2 border-action px-1.5 text-[10px] font-bold uppercase text-action">Keep</span>
      <div class="mt-7 h-2.5 w-24 rounded bg-ink/25" /><div class="mt-2 h-2 w-16 rounded bg-ink/10" />
      <span class="mt-3 inline-block rounded-pill bg-danger-soft px-2 text-[10px] text-danger">CPU 92%</span>
    </div>
  </div>
  <div class="flex items-center gap-3"><span class="grid size-8 place-items-center rounded-full border border-line text-danger">✕</span><span class="grid size-8 place-items-center rounded-full border border-line text-action">✓</span></div>
</div>`,
  thumbState: false,
} satisfies EntryDef
