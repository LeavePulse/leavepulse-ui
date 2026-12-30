import { reactive } from "vue"
import { LpButton, LpKeys, LpContextMenu, LpDropdownMenu, LpIcon } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "DropdownMenu",
  description: "Action menu with icons and danger items.\n\n- An item's `description` is a quieter second line (Archive, inside Move to): a state, a price, what the action does.\n- An item's `disabledReason` turns it off and says why in a muted line under its label (Publish here).\n- Same items as ContextMenu, drawn by the same renderer, so one array serves a row's \"…\" button and its right click alike: submenus (`children`), tick-box items (`checked`, the menu stays open) and shortcut hints (LpKeys: \"Ctrl+D\" reads ⌘D on a Mac) all show in both.\n- Heading: `title`/`subtitle`/`titleIcon` head the menu with what it acts on.\n- `rightClickToo` marks a \"…\" button whose items the row also opens on right-click: each use of it counts toward contextMenuTip(), which then tells the user that right-click works there.",
  components: { LpDropdownMenu, LpButton, LpContextMenu, LpIcon, LpKeys },
  state: () => reactive({
    items: [
      { label: "Edit", icon: "lucide:pencil", shortcut: "Ctrl+E" },
      { label: "Duplicate", icon: "lucide:copy", shortcut: "Ctrl+D" },
      { label: "Publish", icon: "lucide:send", disabledReason: "Fill in the title first" },
      {
        label: "Move to",
        icon: "lucide:folder-input",
        children: [
          { label: "Archive", icon: "lucide:archive", description: "Read only, kept for a year" },
          { label: "Shared", icon: "lucide:users", description: "Seen by 12 people" },
        ],
      },
      { label: "Delete", icon: "lucide:trash-2", shortcut: "Del", danger: true, separatorBefore: true },
    ],
    pinned: true,
    // A tick-box item on top of the shared ones: it stays open on select.
    get rowItems(): object[] {
      return [
        { label: "Pinned", checked: this.pinned, onSelect: () => (this.pinned = !this.pinned) },
        ...this.items,
      ]
    },
  }),
  template: `<div class="flex flex-col items-start gap-4">
  <LpDropdownMenu :items="items" title="Quarterly report.pdf" subtitle="2.4 MB" title-icon="lucide:file-text">
    <template #trigger><LpButton variant="outline">Actions ▾</LpButton></template>
  </LpDropdownMenu>
  <LpContextMenu :items="rowItems" title="Row">
    <div class="flex w-72 items-center justify-between rounded-control border border-line px-3 py-2 text-sm">
      <span>Row (right-click works too)</span>
      <LpDropdownMenu :items="rowItems" title="Row" right-click-too>
        <template #trigger><LpButton size="sm" variant="ghost" aria-label="Row actions">…</LpButton></template>
      </LpDropdownMenu>
    </div>
  </LpContextMenu>
</div>`,
  thumb: `<div class="flex w-56 flex-col items-start gap-1.5">
  <LpButton variant="outline" size="sm">Actions ▾</LpButton>
  <div class="w-full rounded-control border border-line bg-surface-overlay p-1 shadow-panel">
    <div class="flex items-center justify-between gap-3 rounded-inner px-2.5 py-1.5 text-sm transition-colors duration-300" :class="tRow === 0 ? 'bg-brand-soft text-brand' : 'text-ink'"><span class="flex items-center gap-2"><LpIcon name="lucide:pencil" :size="15" />Edit</span><LpKeys combo="Ctrl+E" size="sm" /></div>
    <div class="flex items-center justify-between gap-3 rounded-inner px-2.5 py-1.5 text-sm transition-colors duration-300" :class="tRow === 1 ? 'bg-brand-soft text-brand' : 'text-ink'"><span class="flex items-center gap-2"><LpIcon name="lucide:copy" :size="15" />Duplicate</span><LpKeys combo="Ctrl+D" size="sm" /></div>
    <div class="my-1 h-px bg-line" />
    <div class="flex items-center justify-between gap-3 rounded-inner px-2.5 py-1.5 text-sm text-danger transition-colors duration-300" :class="tRow === 2 ? 'bg-danger-soft' : ''"><span class="flex items-center gap-2"><LpIcon name="lucide:trash-2" :size="15" />Delete</span><LpKeys combo="Del" size="sm" /></div>
  </div>
</div>`,
  thumbLoop: { every: 1500, frames: [{ tRow: 0 }, { tRow: 1 }, { tRow: 2 }, { tRow: 1 }] },
} satisfies EntryDef
