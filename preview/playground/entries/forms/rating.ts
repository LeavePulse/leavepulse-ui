import { reactive } from "vue"
import { LpRating } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Rating",
  description:
    "A score out of a few stars. The stars fill up to the pointer while it hovers, so the score is seen before it is given; when it lands the stars fill in a quick wave and the chosen one pops.\n\n- `half` takes halves (the left half of a star; the right in RTL). A press on the score already given clears it (`clearable`).\n- `texts` names each whole score; the hovered or given one shows beside the stars.\n- `icon` swaps the star (a heart, a flame), `tone` colours it, `size` sm/md/lg. `readonly` shows a score as one image named \"Rated 4.5 of 5\".\n- A radio group to the keyboard: arrows step, Home/End go to the ends, 0 clears. `name` adds a hidden input for a form.",
  components: { LpRating },
  state: () => reactive({ score: 4, half: 3.5, love: 2 }),
  template: `<div class="flex flex-col gap-4">
  <LpRating v-model="score" label="How did the release go?" :texts="['Awful', 'Bad', 'Fine', 'Good', 'Great']" size="lg" />
  <LpRating v-model="half" half label="Answer quality" />
  <LpRating v-model="love" icon="lucide:heart" tone="danger" label="Love" />
  <div class="flex items-center gap-2 text-sm text-muted"><LpRating :model-value="4.5" readonly size="sm" /> 4.5 · 128 reviews</div>
</div>`,
  thumb: `<LpRating :model-value="tScore" size="lg" />`,
  thumbLoop: { every: 900, frames: [{ tScore: 1 }, { tScore: 2 }, { tScore: 3 }, { tScore: 4 }, { tScore: 5 }] },
} satisfies EntryDef
