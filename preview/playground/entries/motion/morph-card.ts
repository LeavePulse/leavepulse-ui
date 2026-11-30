import { LpBadge, LpMorphCard } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Morph card",
  description:
    "A card that grows into its own dialog and shrinks back into place: a server card into its details, a game tile into its page. The eye follows the card, so it never loses where it was.\n\n- `#card` is the tile (a button); the default slot is the dialog's body. It is an LpModal (focus, Escape, Back, stacking) whose panel flies from the card's place and size, and back on close. `v-model:open`, `size`.\n- Under reduced motion it simply opens.",
  components: { LpMorphCard, LpBadge },
  template: `<div class="grid w-[36rem] max-w-full grid-cols-2 gap-3">
  <LpMorphCard v-for="s in [['survival-01', 'Minecraft 1.21', 'success'], ['creative-02', 'Minecraft 1.20', 'neutral']]" :key="s[0]" :title="s[0]" :description="s[1]">
    <template #card><div class="flex flex-col gap-2 p-4"><span class="font-semibold">{{ s[0] }}</span><span class="text-xs text-muted">{{ s[1] }}</span><LpBadge :tone="s[2]" size="sm" class="self-start">{{ s[2] === 'success' ? 'Online' : 'Stopped' }}</LpBadge></div></template>
    <p class="text-sm text-muted">Players, TPS, the console and settings for {{ s[0] }} would be here.</p>
  </LpMorphCard>
</div>`,
  thumb: `<div class="flex items-end gap-2"><div class="h-12 w-20 rounded-card border border-line bg-surface-raised" /><div class="h-20 w-32 rounded-card border border-brand bg-surface-raised shadow-panel" /></div>`,
} satisfies EntryDef
