import { computed, reactive } from "vue"
import { LpCatalogItem, LpResultList, LpSegmented, LpSelect } from "../../../../src"
import { demoExtensions, type DemoExtension } from "../../support/catalog"
import type { EntryDef } from "../shared"

const PAGE = 12

export default {
  name: "ResultList",
  description:
    "Search results to browse and pick from: a search field, the app's filters (`#filters`), a count, the results as a list or a grid, and more on demand. What a result looks like is the app's (`#item`; LpCatalogItem fits).\n\n- `v-model:query` is sent `debounce` ms after the last key (Enter sends at once); the app searches and passes `items` back.\n- `loading` draws rows shaped like results (`#skeleton` for your own shape); `error` shows Try again (`@retry`); nothing found shows a hint, and Clear filters when `filtered` (`@clear`).\n- More: Load more while `hasMore`; `infinite` loads as the end scrolls into view.\n- Keyboard: \"/\" focuses the search, ↓ enters the results; the results are one Tab stop, arrows (and ← → in a grid) move, Home / End jump, ↑ from the top returns to the search, moving past the end asks for more. Bind the slot's `tabindex` on each result's root.",
  components: { LpResultList, LpCatalogItem, LpSelect, LpSegmented },
  state: () => {
    const s = reactive({
      query: "",
      sort: "installs",
      layout: "list" as "list" | "grid",
      shown: PAGE,
      loadingMore: false,
      picked: new Set<string>(),
      sorts: [
        { value: "installs", label: "Most installed" },
        { value: "updated", label: "Recently updated" },
      ],
      layouts: [
        { value: "list", label: "List", icon: "lucide:list" },
        { value: "grid", label: "Grid", icon: "lucide:layout-grid" },
      ],
      matches: computed((): DemoExtension[] => {
        const q = s.query.trim().toLowerCase()
        const list = demoExtensions.filter((e) => !q || e.title.toLowerCase().includes(q) || e.tags.some((t) => t.includes(q)))
        return s.sort === "updated" ? [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) : list
      }),
      more() {
        s.loadingMore = true
        setTimeout(() => {
          s.shown += PAGE
          s.loadingMore = false
        }, 500)
      },
      toggle(id: string, next: boolean) {
        if (next) s.picked.add(id)
        else s.picked.delete(id)
      },
    })
    return s
  },
  template: `<LpResultList
  v-model:query="query"
  class="w-full max-w-3xl"
  :items="matches.slice(0, shown)"
  :item-key="(e) => e.id"
  :total="matches.length"
  :has-more="shown < matches.length"
  :loading-more="loadingMore"
  :layout="layout"
  placeholder="Search extensions"
  infinite
  @load-more="more"
>
  <template #filters>
    <LpSelect v-model="sort" :options="sorts" size="sm" class="min-w-40" aria-label="Order" />
    <LpSegmented v-model="layout" :options="layouts" size="sm" aria-label="Layout" />
  </template>
  <template #item="{ item, tabindex }">
    <LpCatalogItem
      :tabindex="tabindex"
      :variant="layout === 'grid' ? 'card' : 'row'"
      :title="item.title"
      :byline="item.author"
      :summary="item.summary"
      :stats="[{ icon: 'lucide:download', value: item.installs, label: '{count} installs' }]"
      :updated-at="item.updatedAt"
      :tags="item.tags"
      :unavailable="item.unavailable"
      :selected="picked.has(item.id)"
      @toggle="(next) => toggle(item.id, next)"
    />
  </template>
</LpResultList>`,
} satisfies EntryDef
