import { LpBadge, LpMorphCard } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Morph card",
  description:
    "A card that grows into its own dialog and shrinks back into place: a server card into its details, a game tile into its page. The eye follows the card, so it never loses where it was.\n\n- `#card` is the tile (a button); the default slot is the dialog's body. It is an LpModal (focus, Escape, Back, stacking) whose panel flies from the card's place and size, and back on close. `v-model:open`, `size`.\n- Under reduced motion it simply opens.",
  components: { LpMorphCard, LpBadge },
  template: `<div class="grid w-[36rem] max-w-full grid-cols-2 gap-3">
  <LpMorphCard title="api-01" description="Frankfurt">
    <template #card><div class="flex flex-col gap-2 p-4"><span class="font-semibold">api-01</span><span class="text-xs text-muted">Frankfurt</span><LpBadge tone="success" size="sm" class="self-start">Online</LpBadge></div></template>
    <p class="text-sm text-muted">Logs, load and settings for api-01 would be here.</p>
  </LpMorphCard>
  <LpMorphCard title="worker-02" description="Helsinki">
    <template #card><div class="flex flex-col gap-2 p-4"><span class="font-semibold">worker-02</span><span class="text-xs text-muted">Helsinki</span><LpBadge tone="neutral" size="sm" class="self-start">Stopped</LpBadge></div></template>
    <p class="text-sm text-muted">Logs, load and settings for worker-02 would be here.</p>
  </LpMorphCard>
</div>`,
  thumb: `<div class="flex items-end gap-2"><div class="h-12 w-20 rounded-card border border-line bg-surface-raised" /><div class="h-20 w-32 rounded-card border border-brand bg-surface-raised shadow-panel" /></div>`,
} satisfies EntryDef
