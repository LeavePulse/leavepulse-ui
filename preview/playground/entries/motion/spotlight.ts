import { LpCard, LpSpotlight } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Spotlight",
  description:
    "A soft glow that follows the mouse inside a surface, so the tile about to be clicked is lit without a hover border shouting it. On a card it is the `spotlight` prop of LpCard; LpSpotlight wraps anything else. `color`, `size` and `strength` tune it. The position is written to custom properties once per frame, never through a re-render; touch and reduced motion draw nothing.",
  components: { LpSpotlight, LpCard },
  template: `<div class="grid w-[32rem] grid-cols-2 gap-3">
  <LpCard v-for="n in 4" :key="n" spotlight interactive>
    <p class="m-0 text-sm font-medium text-ink">Instance {{ n }}</p>
    <p class="m-0 mt-1 text-xs text-muted">Move the mouse over the cards.</p>
  </LpCard>
  <LpSpotlight color="var(--color-action)" :size="200" :strength="28" class="col-span-2 border border-line bg-surface p-4 text-sm text-muted">
    Any element: LpSpotlight with the action colour.
  </LpSpotlight>
</div>`,
  thumb: `<div class="w-60">
  <LpCard spotlight data-lp-spot :style="{ '--lp-spot-x': tX + 'px', '--lp-spot-y': '40px' }">
    <p class="m-0 text-sm font-medium text-ink">Instance</p>
    <p class="m-0 mt-1 text-xs text-muted">The glow follows the mouse.</p>
  </LpCard>
</div>`,
  thumbLoop: { every: 900, frames: [{ tX: 60 }, { tX: 130 }, { tX: 200 }, { tX: 130 }] },
} satisfies EntryDef
