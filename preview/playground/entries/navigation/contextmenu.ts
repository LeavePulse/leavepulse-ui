import { reactive } from "vue"
import { LpKeys, LpContextMenu, LpIcon } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "ContextMenu",
  description:
    "Right-click menu (reka ContextMenu) with icons, shortcut hints, danger items, separators and nested submenus.\n\n- Shortcut hints are drawn with LpKeys, so \"Ctrl+C\" reads ⌘C on an Apple keyboard.\n- An optional `title` heading names what the menu acts on.\n- Opening: right-click (or long-press) the target.\n- Passthrough: with an empty `items` the element keeps the browser's native menu, so wrappers like Table/Sidebar/Avatar/Card can pass [] to opt out per element.\n- Tip: a left click on an element with a menu counts toward contextMenuTip(); `noHint` leaves an element out of that count (a whole table with only generic items), and table rows with their own menu are what the tip lights.",
  components: { LpContextMenu, LpIcon, LpKeys },
  state: () =>
    reactive({
      items: [
        { label: "Open", icon: "lucide:external-link", shortcut: "⏎" },
        { label: "Copy", icon: "lucide:copy", shortcut: "Ctrl+C" },
        {
          label: "Move to",
          icon: "lucide:folder-input",
          children: [
            { label: "Production", icon: "lucide:server" },
            { label: "Staging", icon: "lucide:flask-conical" },
          ],
        },
        { label: "Delete", icon: "lucide:trash-2", shortcut: "⌫", danger: true, separatorBefore: true },
      ],
    }),
  template: `<LpContextMenu :items="items" title="api-gateway" subtitle="Production \u00b7 3 replicas" title-icon="lucide:server">
  <div class="grid h-32 w-full place-items-center rounded-card border border-dashed border-line text-sm text-muted">
    Right-click here
  </div>
</LpContextMenu>`,
  thumb: `<div class="relative h-36 w-72 rounded-card border border-dashed border-line">
  <span class="absolute left-3 top-3 text-xs text-muted">Right-click here</span>
  <div class="absolute bottom-2 right-3 w-48 rounded-control border border-line bg-surface-overlay p-1 shadow-panel">
    <div class="flex items-center gap-2 px-2.5 pb-1.5 pt-1"><span class="grid size-6 place-items-center rounded-inner bg-surface-soft text-muted"><LpIcon name="lucide:server" :size="13" /></span><span class="truncate text-sm font-medium text-ink">api-gateway</span></div>
    <div class="mb-1 h-px bg-line" />
    <div class="flex items-center justify-between gap-3 rounded-inner px-2.5 py-1.5 text-sm transition-colors duration-300" :class="tRow === 0 ? 'bg-brand-soft text-brand' : 'text-ink'"><span class="flex items-center gap-2"><LpIcon name="lucide:copy" :size="15" />Copy</span><LpKeys combo="Ctrl+C" size="sm" /></div>
    <div class="flex items-center justify-between gap-3 rounded-inner px-2.5 py-1.5 text-sm transition-colors duration-300" :class="tRow === 1 ? 'bg-brand-soft text-brand' : 'text-ink'"><span class="flex items-center gap-2"><LpIcon name="lucide:folder-input" :size="15" />Move to</span><LpIcon name="lucide:chevron-right" :size="14" class="text-muted" /></div>
  </div>
</div>`,
  thumbLoop: { every: 1500, frames: [{ tRow: 0 }, { tRow: 1 }] },
} satisfies EntryDef
