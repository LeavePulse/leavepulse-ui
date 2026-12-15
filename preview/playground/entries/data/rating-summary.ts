import { reactive } from "vue"
import { LpButton, LpRatingSummary } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Rating summary",
  description:
    "Ratings at a glance: the average large with its change against the previous period (`delta`), the stars, how many ratings it is of, and a bar for each score from the top down, so a 4.2 made of fives and ones reads differently from a 4.2 made of fours.\n\n- `counts` by score (`{ 5: 41, 4: 12 }`) or as an array from the top down; `max` (5).\n- The average is worked out from `counts` unless `average` is given.\n- With `@select` the bars are buttons (filter the reviews to that score); `selected` dims the others. A new set of counts slides each bar to its width.",
  components: { LpRatingSummary, LpButton },
  state: () => {
    const s = reactive({
      counts: { 5: 41, 4: 12, 3: 4, 2: 1, 1: 3 } as Record<number, number>,
      picked: null as number | null,
      more() {
        s.counts = { ...s.counts, 5: s.counts[5]! + 5, 1: s.counts[1]! + 1 }
      },
    })
    return s
  },
  template: `<div class="flex w-full max-w-xl flex-col gap-3">
  <div class="rounded-card bg-surface-raised p-5">
    <LpRatingSummary :counts="counts" :delta="0.2" :selected="picked" @select="(n) => (picked = picked === n ? null : n)" />
  </div>
  <div><LpButton size="sm" variant="ghost" @click="more">More ratings</LpButton></div>
</div>`,
  thumb: `<div class="w-80"><LpRatingSummary :counts="{ 5: 41, 4: 12, 3: 4, 2: 1, 1: 3 }" /></div>`,
} satisfies EntryDef
