import { reactive } from "vue"
import { LpDisclosure, LpInput } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Disclosure",
  description: "Collapsible \"show more\" section. label/icon or a #trigger slot; height + fade animate on toggle. scroll-into-view smooth-scrolls the block into view on open so revealed content isn't left below the fold.",
  components: { LpDisclosure, LpInput },
  state: () => reactive({ open: false, value: "" }),
  template: `<!-- scroll-into-view needs a scroll container to demo: this box scrolls,
     and the spacers push the block below the fold. Open it to watch it
     smooth-scroll itself to the top. -->
<div class="h-64 w-80 overflow-auto rounded-card border border-line bg-surface-soft p-3">
  <div class="flex h-40 items-end justify-center text-xs text-muted">↓ scroll down, then open ↓</div>
  <div class="flex flex-col gap-3 py-3">
    <LpDisclosure label="Customize text" icon="lucide:sliders-horizontal" scroll-into-view>
      <LpInput v-model="value" placeholder="Details template…" />
      <p class="text-xs text-muted">Body animates open, fades in, and the block scrolls into view.</p>
    </LpDisclosure>
    <LpDisclosure v-model:open="open" default-open>
      <template #trigger>Advanced (custom #trigger) — {{ open ? "open" : "closed" }}</template>
      <p class="text-sm text-muted">Controlled via v-model:open, starts open.</p>
    </LpDisclosure>
  </div>
  <div class="flex h-40 items-start justify-center text-xs text-muted">extra space below</div>
</div>`,
  thumb: `<div class="w-64">
  <LpDisclosure label="Customize text" icon="lucide:sliders-horizontal" :open="tOpen">
    <p class="m-0 text-sm text-muted">Revealed content eases in under the trigger.</p>
  </LpDisclosure>
</div>`,
  thumbLoop: { every: 1800, frames: [{ tOpen: true }, { tOpen: false }] },
} satisfies EntryDef
