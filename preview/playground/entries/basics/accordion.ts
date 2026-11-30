import { reactive } from "vue"
import { LpAccordion, LpSegmented, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Accordion",
  description:
    "Sections that fold, as a set: a settings page in groups, a FAQ, the steps of a long form. LpDisclosure is one such section alone.\n\n- `items` (title, description, icon, disabled); a named slot per section's `value`, or the default slot with `{ item }`.\n- One open at a time by default (opening one closes the other); `multiple` keeps several open and v-model becomes an array; `:collapsible=\"false\"` keeps one always open.\n- Headers are buttons with aria-expanded; ↑ ↓ Home End move between them. The body folds with LpCollapse's motion.",
  components: { LpAccordion, LpSegmented, LpSwitch },
  state: () =>
    reactive({
      open: "network" as string | string[] | null,
      many: ["network"] as string[],
      mode: "single",
      modes: [
        { value: "single", label: "Single" },
        { value: "multiple", label: "Multiple" },
      ],
      items: [
        { value: "network", title: "Network", description: "Port, address, proxy", icon: "lucide:network" },
        { value: "world", title: "World", description: "Seed, difficulty, view distance", icon: "lucide:globe" },
        { value: "backups", title: "Backups", description: "Schedule and retention", icon: "lucide:archive" },
        { value: "danger", title: "Danger zone", description: "Owner only", icon: "lucide:shield-alert", disabled: true },
      ],
      online: true,
      pvp: false,
    }),
  template: `<div class="flex w-[28rem] max-w-full flex-col gap-3">
  <LpSegmented v-model="mode" :options="modes" size="sm" aria-label="Mode" />
  <LpAccordion v-if="mode === 'single'" v-model="open" :items="items">
    <template #network>Port 25565 on 0.0.0.0, no proxy.</template>
    <template #world><div class="flex flex-col gap-2"><LpSwitch v-model="pvp" label="PvP" /><LpSwitch v-model="online" label="Online mode" /></div></template>
    <template #default="{ item }">Settings for {{ item.title.toLowerCase() }}.</template>
  </LpAccordion>
  <LpAccordion v-else v-model="many" :items="items" multiple>
    <template #default="{ item }">Settings for {{ item.title.toLowerCase() }}.</template>
  </LpAccordion>
</div>`,
  thumbState: false,
  thumb: `<div class="w-56 divide-y divide-line rounded-card border border-line text-xs">
  <div class="flex items-center justify-between px-3 py-2 font-semibold">Network <span class="rotate-180 text-muted">⌄</span></div>
  <div class="px-3 pb-2 text-muted">Port 25565, no proxy</div>
  <div class="flex items-center justify-between px-3 py-2 font-semibold">World <span class="text-muted">⌄</span></div>
  <div class="flex items-center justify-between px-3 py-2 font-semibold">Backups <span class="text-muted">⌄</span></div>
</div>`,
} satisfies EntryDef
