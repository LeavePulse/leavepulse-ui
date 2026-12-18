import { reactive } from "vue"
import { LpBadge, LpTable } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Table · Layouts",
  description:
    "The same rows and tools drawn three ways: `layout` (v-model) is `table`, `cards` or `list`, and `layouts` offers a switch between them in the bar, remembered with `persist`.\n\n- Cards and list lines are built from the columns and their `#cell-*` slots: the first column names the row, the rest are its facts.\n- `#card` draws the inside of a card edge to edge (it gets `row`, `selected`, `toggle`, `openMenu`); the frame, selection, focus and menu stay the table's.\n- Without a header the sort and the column funnels move to the bar; selection, the row menu, keyboard, export, grouping and the palette work in every layout.\n- `layoutBelow` turns a table into a list while it is narrower than that (the narrow frame below); `variant=\"plain\"` drops the frame for a table already inside a card, and `headerCase=\"none\"` (there in its table layout) writes the headers as given.\n- `virtualRowHeight` and `virtualEstimate` window the `table` and `list` layouts, not cards. Not in cards and lists: column resizing and pins, which are about a header.",
  components: { LpTable, LpBadge },
  state: () =>
    reactive({
      layout: "cards",
      selected: [] as string[],
      columns: [
        { key: "name", label: "Server", sortable: true },
        { key: "region", label: "Region", sortable: true, filterable: true },
        { key: "state", label: "State", filterable: true },
        { key: "cpu", label: "CPU", align: "right", sortable: true },
      ],
      rows: [
        { name: "fra-01", region: "Frankfurt", state: "online", cpu: 42 },
        { name: "fra-02", region: "Frankfurt", state: "degraded", cpu: 91 },
        { name: "waw-01", region: "Warsaw", state: "online", cpu: 17 },
        { name: "kyiv-01", region: "Kyiv", state: "offline", cpu: 0 },
        { name: "kyiv-02", region: "Kyiv", state: "online", cpu: 63 },
      ],
      tone: (state: string) => (state === "online" ? "success" : state === "degraded" ? "warning" : "danger"),
      rowMenu: (row: { name: string }) => ({
        title: row.name,
        items: [{ label: "Copy name", icon: "lucide:copy", onSelect: () => navigator.clipboard?.writeText(row.name) }],
      }),
    }),
  template: `<div class="flex flex-col gap-6">
  <LpTable
    v-model:layout="layout"
    v-model:selected="selected"
    :columns="columns"
    :rows="rows"
    row-key="name"
    :layouts="['table', 'cards', 'list']"
    :row-menu="rowMenu"
    selectable="hold"
    persist="preview-layouts"
    exportable
    summary
  >
    <template #cell-state="{ value }"><LpBadge :tone="tone(value)" size="sm">{{ value }}</LpBadge></template>
    <template #cell-cpu="{ value }"><span class="tabular-nums">{{ value }}%</span></template>
  </LpTable>
  <div class="max-w-sm">
    <LpTable :columns="columns" :rows="rows" row-key="name" :layout-below="480" variant="plain" header-case="none">
      <template #cell-state="{ value }"><LpBadge :tone="tone(value)" size="sm">{{ value }}</LpBadge></template>
    </LpTable>
  </div>
</div>`,
  thumb: `<div class="flex gap-3">
  <div class="w-32 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface-raised"><div class="flex items-center gap-2 px-2 py-1.5"><span class="size-1.5 rounded-full bg-action" /><div class="h-1.5 rounded bg-ink/20" style="width:40px" /><div class="ms-auto h-1.5 w-6 rounded bg-ink/10" /></div><div class="flex items-center gap-2 px-2 py-1.5"><span class="size-1.5 rounded-full bg-action" /><div class="h-1.5 rounded bg-ink/20" style="width:52px" /><div class="ms-auto h-1.5 w-6 rounded bg-ink/10" /></div><div class="flex items-center gap-2 px-2 py-1.5"><span class="size-1.5 rounded-full bg-danger" /><div class="h-1.5 rounded bg-ink/20" style="width:34px" /><div class="ms-auto h-1.5 w-6 rounded bg-ink/10" /></div><div class="flex items-center gap-2 px-2 py-1.5"><span class="size-1.5 rounded-full bg-action" /><div class="h-1.5 rounded bg-ink/20" style="width:46px" /><div class="ms-auto h-1.5 w-6 rounded bg-ink/10" /></div></div>
  <div class="flex w-24 flex-col gap-1.5"><div class="rounded-control border border-line bg-surface-raised p-2"><div class="h-1.5 w-12 rounded bg-ink/25" /><div class="mt-1.5 h-1.5 w-8 rounded bg-ink/10" /></div><div class="rounded-control border border-line bg-surface-raised p-2"><div class="h-1.5 w-12 rounded bg-ink/25" /><div class="mt-1.5 h-1.5 w-8 rounded bg-ink/10" /></div><div class="rounded-control border border-line bg-surface-raised p-2"><div class="h-1.5 w-12 rounded bg-ink/25" /><div class="mt-1.5 h-1.5 w-8 rounded bg-ink/10" /></div></div>
</div>`,
  thumbState: false,
} satisfies EntryDef
