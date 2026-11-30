import { reactive } from "vue"
import { LpButton, LpContextMenu, LpDropdownMenu, type MenuItem } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "One set of menu actions",
  description: "The row's button and right-click menu share one items array, including submenus. Change an action once and both entry points agree. A popover is for arbitrary content rather than a list of commands.",
  related: [
    { id: "dropdown", description: "An explicit button opens a list of commands; clicking the button again closes it." },
    { id: "contextmenu", description: "The same commands on right-click, scoped to the item under the pointer." },
    { id: "popover", description: "A small floating panel containing custom content or fields." },
    { id: "tooltip", description: "A short explanation on hover or focus, without interactive actions." },
  ],
  components: { LpContextMenu, LpDropdownMenu, LpButton },
  state: () => {
    const state = reactive({ selected: "No action yet", items: [] as MenuItem[] })
    state.items = [
      { label: "Open", icon: "lucide:external-link", onSelect: () => { state.selected = "Opened api-gateway" } },
      { label: "Move to", icon: "lucide:folder-input", children: [
        { label: "Production", onSelect: () => { state.selected = "Moved to Production" } },
        { label: "Staging", onSelect: () => { state.selected = "Moved to Staging" } },
      ] },
    ]
    return state
  },
  template: `<div class="flex w-full max-w-md flex-col gap-3">
  <LpContextMenu :items="items" title="api-gateway">
    <div class="flex items-center justify-between gap-4 rounded-card border border-line p-4">
      <span class="text-sm">api-gateway <span class="text-muted">· right-click this row</span></span>
      <LpDropdownMenu :items="items" title="api-gateway" right-click-too>
        <template #trigger><LpButton size="sm" variant="ghost" aria-label="Service actions">•••</LpButton></template>
      </LpDropdownMenu>
    </div>
  </LpContextMenu>
  <output class="text-sm text-muted" aria-live="polite">{{ selected }}</output>
</div>`,
  thumbState: false,
  thumb: `<div class="flex w-64 items-center justify-between rounded-card border border-line p-3 text-sm"><span>api-gateway</span><LpButton size="sm" variant="ghost">•••</LpButton></div>`,
} satisfies EntryDef
