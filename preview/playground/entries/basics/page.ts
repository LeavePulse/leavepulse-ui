import { reactive } from "vue"
import { LpButton, LpFilterBar, LpObjectRow, LpPage, LpSegmented, LpTabs } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Page",
  description:
    "The frame of one page: a title (32px, or 20px with `size=\"md\"` under an app header that already names it), a line under it, one primary action on the right with the rest in a \"…\" menu (`menu`), one strip of tabs, one toolbar, then the content, in a centred column.\n\n- Widths: `read` 760 (forms, settings, documents), `list` 1040 (people, objects, journals), `grid` 1240 (dashboards, a profile with its `#aside`), `full` (editors, canvases). Inside LpAppShell give the shell's page part no width of its own (`:ui=\"{ page: 'max-w-none' }\"`).\n- Rhythm: header to tabs 24px, tabs to toolbar 16, toolbar to content 16, blocks of content 32 apart.\n- Filling the window: the page sets `--lp-body-height`, the height left under its header, tabs and toolbar (from LpAppShell's `--lp-content-height`, or the dynamic viewport outside a shell), so a console tab fills the window with `class=\"h-(--lp-body-height)\"` and no sums of its own.\n- `#aside` is a fixed 320px column at the left that stays in view while the body scrolls (a person's passport beside their profile).\n\nThe frame keeps the primary action in one place on every page and the rest a menu away, which is what makes a dozen pages read as one app.",
  components: { LpPage, LpButton, LpTabs, LpFilterBar, LpObjectRow, LpSegmented },
  state: () =>
    reactive({
      width: "list",
      tab: "issued",
      search: "",
      filters: {} as Record<string, unknown>,
      tabs: [
        { value: "issued", label: "Issued", badge: 12 },
        { value: "waiting", label: "Waiting for a decision", badge: 3 },
        { value: "blocked", label: "Blocked list" },
        { value: "history", label: "History" },
      ],
      menu: [
        { label: "Export CSV", icon: "lucide:file-spreadsheet" },
        { label: "Journal", icon: "lucide:scroll-text" },
        { label: "Settings", icon: "lucide:settings" },
      ],
      widths: [
        { value: "read", label: "read" },
        { value: "list", label: "list" },
        { value: "grid", label: "grid" },
      ],
    }),
  template: `<div class="flex w-full flex-col gap-4">
  <LpSegmented v-model="width" :options="widths" size="sm" />
  <div class="w-full rounded-card border border-dashed border-line p-6">
    <LpPage :width="width" title="Keycards" description="Who holds a key, who is waiting for one, and who may not get one." :menu="menu">
      <template #actions><LpButton variant="solid" icon="lucide:plus">Request a key</LpButton></template>
      <template #tabs><LpTabs v-model="tab" :items="tabs" overflow="more" /></template>
      <template #toolbar><LpFilterBar v-model="filters" v-model:search="search" :filters="[{ key: 'state', label: 'State', inline: true, options: [{ value: 'active', label: 'Active' }, { value: 'expired', label: 'Expired' }] }]" /></template>
      <div class="flex flex-col">
        <LpObjectRow icon="lucide:key-round" icon-tone="success" title="Keycard A-112" sub="Held by Mira · approved by Lex" value="12 d left" href="#" />
        <LpObjectRow icon="lucide:key-round" icon-tone="success" title="Keycard A-118" sub="Held by Oren · approved by Lex" value="3 d left" value-tone="warning" href="#" />
        <LpObjectRow icon="lucide:key-round" icon-tone="neutral" title="Keycard B-004" sub="Held by Sana · approved by Ivo" value="Expired" value-tone="danger" href="#" />
      </div>
    </LpPage>
  </div>
</div>`,
  thumb: `<div class="w-72"><LpPage title="Keycards" size="md" width="full">
  <template #actions><LpButton size="sm" variant="solid" icon="lucide:plus">Request</LpButton></template>
  <div class="h-10 rounded-tile bg-surface-inset" />
</LpPage></div>`,
} satisfies EntryDef
