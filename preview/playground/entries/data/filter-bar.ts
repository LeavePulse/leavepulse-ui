import { reactive } from "vue"
import { LpFilterBar, LpSegmented } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Filter bar",
  description:
    "Search, filters and the view in one line, with about five controls in sight: the search field, a button for each `inline` filter (up to `max-inline`, 2), a \"Filters\" button with the rest (its count of set filters on it), and `#view` / `#actions` on the right. A set filter shows as a chip with its value and a cross; \"Reset\" clears them all. On a phone a search with several buttons after it takes a row of its own, and the buttons share the next.\n\n- Filters are data: `{ key, label, kind: 'one' | 'many' | 'toggle', options, inline }`. The value of each lives in the `v-model` object under its `key`; the bar never filters anything itself.\n- In the \"Filters\" menu a filter with options is a submenu (one-of, or ticks for `many`), a toggle is a tick.\n- `filterChips(filters, value)` and `filterBarActiveCount` give an app the same reading for its own summary line.",
  components: { LpFilterBar, LpSegmented },
  state: () =>
    reactive({
      search: "",
      value: { status: "active" } as Record<string, unknown>,
      view: "list",
      views: [
        { value: "list", label: "List", icon: "lucide:list" },
        { value: "table", label: "Table", icon: "lucide:table" },
      ],
      filters: [
        { key: "status", label: "Status", inline: true, options: [{ value: "active", label: "Active", swatch: "var(--color-action)" }, { value: "expired", label: "Expired", swatch: "var(--color-danger)" }] },
        { key: "branch", label: "Branch", inline: true, kind: "many", options: [{ value: "support", label: "Support" }, { value: "events", label: "Events" }, { value: "media", label: "Media" }] },
        { key: "rank", label: "Rank", kind: "many", icon: "lucide:shield", options: [{ value: "junior", label: "Junior" }, { value: "senior", label: "Senior" }, { value: "lead", label: "Lead" }] },
        { key: "vacation", label: "On vacation", kind: "toggle", icon: "lucide:palmtree" },
        { key: "period", label: "Period", icon: "lucide:calendar", options: [{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }] },
      ],
    }),
  template: `<div class="flex w-full max-w-3xl flex-col gap-3">
  <LpFilterBar v-model="value" v-model:search="search" :filters="filters" search-placeholder="Search people">
    <template #view><LpSegmented v-model="view" :options="views" size="sm" /></template>
  </LpFilterBar>
  <pre class="m-0 rounded-tile bg-surface-inset p-3 text-xs text-muted" data-testid="filter-value">{{ JSON.stringify({ search, ...value }) }}</pre>
</div>`,
  thumb: `<div class="w-80"><LpFilterBar :model-value="{ status: 'active' }" :filters="filters" :chips="false" /></div>`,
} satisfies EntryDef
