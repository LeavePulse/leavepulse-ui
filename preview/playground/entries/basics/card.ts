import { reactive } from "vue"
import { LpCard, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Card",
  description:
    "Surface container in raised, flat or ghost.\n\n- Menu: `menuItems` gives a right-click menu, headed by `menuTitle` / `menuSubtitle`; items arriving late no longer remount the card's content.\n- Loading: `loading` keeps the surface and pulses a skeleton in place of the content (a few lines by default, or the `#loading` slot written as the real layout with `.lp-skeleton-item` blocks); the swap to the content eases its height.\n- Accent: `accent` draws a stripe down the leading edge in ANY CSS colour, for a value that arrives from data (a Discord role colour, a per-project hex) rather than from the palette. It costs no layout, so accented and plain cards line their content up.",
  components: { LpCard, LpSwitch },
  state: () =>
    reactive({
      loading: false,
      cardMenu: [
        { label: "Rename", icon: "lucide:pencil" },
        { label: "Duplicate", icon: "lucide:copy" },
        { label: "Delete", icon: "lucide:trash-2", danger: true, separatorBefore: true },
      ],
    }),
  template: `<div class="flex flex-col gap-3">
  <label class="flex items-center gap-2 text-sm text-muted"><LpSwitch v-model="loading" /> Loading</label>
  <div class="grid w-full grid-cols-3 gap-3">
    <LpCard :loading="loading">Raised</LpCard>
    <LpCard variant="flat" :loading="loading">
      Flat
      <template #loading><div class="lp-skeleton-item h-5 w-12 rounded-control" /></template>
    </LpCard>
    <LpCard variant="flat" interactive :menu-items="cardMenu" menu-title="Project card" menu-subtitle="ger-01-p">Right-click me</LpCard>
  </div>
  <div class="grid w-full grid-cols-3 gap-3">
    <LpCard accent="#5865F2">accent="#5865F2"</LpCard>
    <LpCard accent="var(--color-action)">accent="var(--color-action)"</LpCard>
    <LpCard accent="#eb459e" accent-width="6px" interactive>accent-width="6px"</LpCard>
  </div>
</div>`,
  thumb: `<div class="grid w-64 grid-cols-2 gap-3">
  <LpCard class="text-sm">Raised</LpCard>
  <LpCard variant="flat" class="text-sm">Flat</LpCard>
  <LpCard accent="#5865F2" class="col-span-2 text-sm">Accent stripe</LpCard>
</div>`,
} satisfies EntryDef
