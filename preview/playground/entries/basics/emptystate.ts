import { LpButton, LpEmptyState, LpSwap } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "EmptyState",
  description: "Placeholder for empty lists.",
  components: { LpEmptyState, LpButton, LpSwap },
  template: `<LpEmptyState icon="lucide:inbox" title="No servers yet" description="Add your first server to start monitoring.">
  <LpButton variant="solid" size="sm">Add server</LpButton>
</LpEmptyState>`,
  thumb: `<LpSwap :swap-key="tEmpty">
  <LpEmptyState v-if="tEmpty === 0" icon="lucide:inbox" title="No servers yet" description="Add your first server." class="py-2">
    <LpButton variant="solid" size="sm">Add server</LpButton>
  </LpEmptyState>
  <LpEmptyState v-else-if="tEmpty === 1" icon="lucide:search-x" title="Nothing found" description="Try another search." class="py-2">
    <LpButton variant="outline" size="sm">Clear search</LpButton>
  </LpEmptyState>
  <LpEmptyState v-else icon="lucide:bell-off" title="All caught up" description="No new notifications." class="py-2">
    <LpButton variant="outline" size="sm">Open inbox</LpButton>
  </LpEmptyState>
</LpSwap>`,
  thumbLoop: { every: 2200, frames: [{ tEmpty: 0 }, { tEmpty: 1 }, { tEmpty: 2 }] },
} satisfies EntryDef
