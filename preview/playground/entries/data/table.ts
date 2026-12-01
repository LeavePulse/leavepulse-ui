import { reactive, ref } from "vue"
import { LpBadge, LpButton, LpIcon, LpInput, LpSwitch, LpTable, LpSegmented, useTableFilterChoice, type TableFilters } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Table",
  description:
    "Data-driven table: typed columns, a row key, cell slots and an empty state, with sorting, selection, filters and a row menu built in.\n\n- Columns: `align`, `width`, `sortable`; `sortValue` maps a row to what it sorts by, `compare` takes over the ordering; `hideBelow` leaves a column out while the table is narrower than that (Status below 520px here).\n- Cells: per-column scoped slots `#cell-<key>`; `emptyCell=\"—\"` fills empty values (null, undefined, \"\") where no slot draws them, a column's `emptyCell` over it.\n- Sorting: client or server via `v-model:sort`.\n- Selection: `v-model:selected`; press a row's tick and drag down the column to tick a run, Ctrl+A ticks all, Escape clears. `selectable=\"hold\"` hides the ticks until a long press; the `#bulk` slot holds actions for the selection.\n- Row menu: `rowMenu` returns the items, or `{ title, subtitle, icon, items }` to head it with the row's name.\n- Filters: a `filterable` column gets a funnel with values and counts, `Only`, All / None / Invert; filters in force show as chips with the row count. The page can own them (`v-model:filters`), and `useTableFilterChoice` turns a column into a choice for LpSegmented or tiles; `filterValues`, `filterCounts: false` and `filtered` with `@reset-filters` cover rows narrowed upstream. None (or unticking every value) shows no rows at all, new values included, and the chip says so; from the page, `showNothing()` writes that state, apart from no filter (`{}`).\n- Loading: `loading` draws skeleton rows in the shape of the columns while empty and dims them while refreshing; `load` makes it server-backed (paging, sort and header filters done by the server, debounced and abortable); its own fetch is reported as `update:loading` and exposed as `loading` on the table ref.\n- Header case: `headerCase=\"none\"` writes the column headers as given instead of in spaced capitals (`\"upper\"`); unset, the theme decides through `--lp-table-header-transform` and `--lp-table-header-tracking`.\n- Also: `stickyHeader`, `density`, `summary`, and `persist` (sort, filters and hidden columns remembered across visits).",
  components: { LpTable, LpBadge, LpButton, LpIcon, LpInput, LpSegmented, LpSwitch },
  state: () => {
    const issueFilters = ref<TableFilters>({})
    const s = reactive({
      loading: false,
      sort: { key: "amount", dir: "desc" },
      selected: ["ORD-1041"],
      columns: [
        { key: "id", label: "Order", width: "30%", sortable: true, nowrap: true },
        { key: "amount", label: "Amount", align: "right", sortable: true },
        { key: "status", label: "Status", align: "center", hideBelow: 520 },
        { key: "actions", label: "", align: "right", width: "48px" },
      ],
      rows: [
        { id: "ORD-1042", amount: 12, status: "paid" },
        { id: "ORD-1041", amount: 12, status: "pending" },
        { id: "ORD-1040", amount: 24, status: "failed" },
        { id: "ORD-1039", amount: 8, status: "paid" },
      ],
      // A longer set so the sticky-header table actually scrolls.
      manyRows: Array.from({ length: 40 }, (_, i) => ({
        id: `ORD-${1100 + i}`,
        amount: ((i * 37) % 90) + 5,
        status: (["paid", "pending", "failed"] as const)[i % 3],
      })),
      asyncColumns: [
        { key: "id", label: "Order", width: "30%", sortable: true, nowrap: true },
        { key: "amount", label: "Amount", align: "right", sortable: true },
        { key: "status", label: "Status", align: "center", filterable: true },
      ],
      // A stand-in server: filters, sorts and pages 40 orders after a delay.
      async loadOrders(query: { page: number; pageSize: number; sort: { key: string; dir: string } | null; hidden: Record<string, unknown[]> }, signal: AbortSignal) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(resolve, 350)
          signal.addEventListener("abort", () => { clearTimeout(timer); reject(new DOMException("aborted", "AbortError")) })
        })
        const all = s.manyRows as { id: string; amount: number; status: string }[]
        let rows = all.filter((r) => !(query.hidden.status ?? []).includes(r.status))
        if (query.sort) {
          const { key, dir } = query.sort
          rows = [...rows].sort((a, b) => (a[key as "amount"] > b[key as "amount"] ? 1 : -1) * (dir === "asc" ? 1 : -1))
        }
        const start = (query.page - 1) * query.pageSize
        return {
          rows: rows.slice(start, start + query.pageSize),
          total: rows.length,
          facets: { status: [...new Set(all.map((r) => r.status))] },
        }
      },
      // Many values per column, for the filter popover and hold-to-select.
      issueColumns: [
        { key: "title", label: "Issue", width: "40%", sortable: true },
        { key: "status", label: "Status", filterable: true },
        { key: "owner", label: "Owner", filterable: true, sortable: true },
        { key: "points", label: "Points", align: "right", sortable: true },
      ],
      issues: Array.from({ length: 60 }, (_, i) => ({
        id: i + 1,
        title: ["Login loops", "Slow search", "Broken export", "Typo in footer", "Flaky test", "Memory leak"][i % 6] + " #" + (i + 1),
        status: ["Open", "Triaged", "In progress", "In review", "Blocked", "QA", "Ready", "Released", "Reopened", "Won't fix", "Duplicate", "Closed"][(i * 7) % 12],
        owner: ["Ada", "Grace", "Linus", "Margaret", "Ken", "Barbara"][(i * 5) % 6],
        points: [1, 2, 3, 5, 8, 13][(i * 3) % 6],
      })),
      issueSelection: [] as number[],
      issueFilters,
      issueStage: useTableFilterChoice(issueFilters, "status", {
        all: null,
        active: ["Open", "Triaged", "In progress", "In review", "Blocked", "QA", "Ready", "Reopened"],
        done: ["Released", "Won't fix", "Duplicate", "Closed"],
      }),
      issueSearch: "",
      closeSelected() {
        for (const issue of s.issues) if (s.issueSelection.includes(issue.id)) issue.status = "Closed"
        s.issueSelection = []
      },
      serverSelection: [] as string[],
      allMatching: false,
      // Custom ordering: priority by rank, not alphabet; version by its numbers.
      ticketColumns: [
        { key: "title", label: "Ticket", width: "40%" },
        {
          key: "priority",
          label: "Priority",
          sortable: true,
          sortValue: (row: { priority: string }) => ["low", "medium", "high", "urgent"].indexOf(row.priority),
        },
        {
          key: "version",
          label: "Fixed in",
          align: "right",
          sortable: true,
          compare: (a: { version: string }, b: { version: string }) =>
            a.version.localeCompare(b.version, undefined, { numeric: true }),
        },
      ],
      tickets: [
        { title: "Login loops", priority: "urgent", version: "2.10.0" },
        { title: "Typo in footer", priority: "low", version: "2.9.1" },
        { title: "Slow search", priority: "high", version: "2.10.2" },
        { title: "Dark mode glitch", priority: "medium", version: "2.2.0" },
      ],
      ticketSort: { key: "priority", dir: "desc" },
      // Per-row menu: the right-clicked row's items, headed by its id.
      rowMenu(row: { id: string; status: string; amount: number }) {
        return {
          title: row.id,
          subtitle: `€${row.amount.toFixed(2)} · ${row.status}`,
          icon: "lucide:receipt",
          items: [
          { label: "Copy ID", icon: "lucide:copy", onSelect: () => navigator.clipboard?.writeText(row.id) },
          {
            label: "Mark as paid",
            icon: "lucide:check-circle",
            disabled: row.status === "paid",
            onSelect: () => { row.status = "paid" },
            separatorBefore: true,
          },
          {
            label: "Delete",
            icon: "lucide:trash-2",
            danger: true,
            onSelect: () => { s.rows = s.rows.filter((r) => r.id !== row.id) },
          },
          ],
        }
      },
    })
    return s
  },
  template: `<div class="flex flex-col gap-2">
  <label class="flex items-center gap-2 text-sm text-muted"><LpSwitch v-model="loading" /> Loading (empty table)</label>
  <LpTable
    :columns="columns"
    :rows="loading ? [] : rows"
    :loading="loading"
    row-key="id"
    selectable
    exportable
    export-filename="orders"
    :row-menu="rowMenu"
    v-model:selected="selected"
    v-model:sort="sort"
  >
    <template #cell-amount="{ value }">€{{ value.toFixed(2) }}</template>
    <template #cell-status="{ value }">
      <LpBadge :tone="value === 'paid' ? 'success' : value === 'pending' ? 'neutral' : 'danger'">
        {{ value }}
      </LpBadge>
    </template>
    <template #cell-actions="{ openMenu }">
      <LpButton variant="ghost" size="sm" square aria-label="Actions" @click.stop="openMenu">
        <LpIcon name="lucide:more-vertical" />
      </LpButton>
    </template>
  </LpTable>
  <p class="text-xs text-muted">Sorted by {{ sort?.key ?? '—' }} {{ sort?.dir ?? '' }} · {{ selected.length }} selected · right-click a row, or open its menu from the button</p>

  <!-- Fixed height + stickyHeader: scrolls via LpScrollArea, header pins to top. -->
  <p class="mt-2 text-xs font-medium text-muted">Many values — open the funnel on Status or Owner; the Stage switch above and the Status funnel are one filter (v-model:filters with useTableFilterChoice). To select: hover a row and click the box at its left edge, or press and hold a row, then keep holding and drag over others; once rows are selected a click adds or removes one, Escape clears:</p>
  <div class="flex flex-wrap items-center gap-2">
    <LpInput v-model="issueSearch" size="sm" icon="lucide:search" placeholder="Search issues" aria-label="Search issues" class="w-56" />
    <LpSegmented v-model="issueStage" size="sm" :options="[{ value: 'all', label: 'All' }, { value: 'active', label: 'Active' }, { value: 'done', label: 'Done' }]" aria-label="Stage" />
  </div>
  <LpTable
    :columns="issueColumns"
    :rows="issueSearch ? issues.filter((i) => i.title.toLowerCase().includes(issueSearch.toLowerCase())) : issues"
    v-model:filters="issueFilters"
    :filtered="!!issueSearch"
    @reset-filters="issueSearch = ''"
    row-key="id"
    selectable="hold"
    sticky-header
    density="compact"
    summary
    persist="preview-issues"
    v-model:selected="issueSelection"
    class="h-80"
  >
    <template #bulk>
      <LpButton size="sm" variant="outline" @click="closeSelected">Close selected</LpButton>
    </template>
  </LpTable>

  <p class="mt-2 text-xs font-medium text-muted">sortValue and compare — Priority sorts by rank, Fixed in by version number:</p>
  <LpTable :columns="ticketColumns" :rows="tickets" row-key="title" v-model:sort="ticketSort" />

  <p class="mt-2 text-xs font-medium text-muted">stickyHeader — scroll the table, the header stays:</p>
  <LpTable
    :columns="columns"
    :rows="manyRows"
    row-key="id"
    sticky-header
    class="h-64"
  >
    <template #cell-amount="{ value }">€{{ value.toFixed(2) }}</template>
    <template #cell-status="{ value }">
      <LpBadge :tone="value === 'paid' ? 'success' : value === 'pending' ? 'neutral' : 'danger'">
        {{ value }}
      </LpBadge>
    </template>
  </LpTable>

  <p class="mt-2 text-xs font-medium text-muted">load — the server pages, sorts and filters; tick the header box, then "Select all" goes past the page:</p>
  <LpTable
    :columns="asyncColumns"
    :load="loadOrders"
    :page-size="8"
    row-key="id"
    selectable
    v-model:selected="serverSelection"
    v-model:all-matching="allMatching"
  >
    <template #cell-amount="{ value }">€{{ value.toFixed(2) }}</template>
    <template #cell-status="{ value }">
      <LpBadge :tone="value === 'paid' ? 'success' : value === 'pending' ? 'neutral' : 'danger'">
        {{ value }}
      </LpBadge>
    </template>
  </LpTable>
</div>`,
  thumb: `<div class="w-72">
  <LpTable
    :columns="[{ key: 'id', label: 'Order', nowrap: true }, { key: 'amount', label: 'Amount', align: 'right' }, { key: 'status', label: 'Status', align: 'center' }]"
    :rows="tRows"
    row-key="id"
    density="compact"
  >
    <template #cell-amount="{ value }">€{{ value.toFixed(2) }}</template>
    <template #cell-status="{ value }">
      <LpBadge :tone="value === 'paid' ? 'success' : value === 'pending' ? 'neutral' : 'danger'">{{ value }}</LpBadge>
    </template>
  </LpTable>
</div>`,
  thumbLoop: {
    every: 2000,
    frames: [
      { tRows: [{ id: "ORD-1042", amount: 12, status: "paid" }, { id: "ORD-1041", amount: 12, status: "pending" }, { id: "ORD-1040", amount: 24, status: "failed" }] },
      { tRows: [{ id: "ORD-1042", amount: 12, status: "paid" }, { id: "ORD-1041", amount: 12, status: "paid" }, { id: "ORD-1040", amount: 24, status: "failed" }] },
      { tRows: [{ id: "ORD-1043", amount: 31, status: "pending" }, { id: "ORD-1042", amount: 12, status: "paid" }, { id: "ORD-1041", amount: 12, status: "paid" }] },
    ],
  },
} satisfies EntryDef
