import { reactive } from "vue"
import { DEFAULT_ADDON_FILTERS, LpAddonBrowser, LpAddonPlan, addonKey, type AddonFilters, type AddonHit, type AddonPlan, type AddonRef } from "../../../../src"
import { addonCategories, addonNames, addonSorts, searchAddons } from "../../support/addons"
import type { EntryDef } from "../shared"

export default {
  name: "AddonBrowser",
  description:
    "A catalogue of add-ons to search and pick from, for a launcher's mod browser or a game panel's plugin page. Provider-neutral: the app searches (Modrinth, Hangar, CurseForge, its own backend) and hands the hits in.\n\n- Search: `v-model:query`, sent `debounce` ms (300) after the last key; Enter sends at once. \"/\" focuses it from anywhere (in the shortcuts reference).\n- Filters: `v-model:filters` (`AddonFilters`): `categories` and `sort` go to the app's query; the Runs on side and \"Show not downloadable\" also filter the hits shown, so a catalogue that cannot filter by them still reads right.\n- More: Load more while `hasMore`; `infinite` loads as the end scrolls into view. `loading` draws rows shaped like hits; `error` shows Try again (`@retry`).\n- Keyboard: ↓ from the search to the first hit, ↑ ↓ Home End between hits (one Tab stop), Enter opens (`@open`), Space toggles in the plan (`@toggle`).\n- Each hit is an LpAddonHit with its right-click menu; `#hit` draws your own.\n\nHere: 300 fake hits, 24 a page with a 500 ms delay; type \"fail\" to see the error state. The plan beside it is LpAddonPlan.",
  components: { LpAddonBrowser, LpAddonPlan },
  state: () => {
    const PAGE = 24
    const s = reactive({
      query: "",
      filters: { ...DEFAULT_ADDON_FILTERS, sort: "relevance" } as AddonFilters,
      hits: [] as AddonHit[],
      total: 0,
      loading: false,
      loadingMore: false,
      error: "",
      categories: addonCategories,
      sorts: addonSorts,
      plan: { items: [], conflicts: [], unsatisfied: [], blocked: [] } as AddonPlan,
      names: addonNames,
      opened: "",
      search(more = false) {
        if (more) s.loadingMore = true
        else s.loading = true
        s.error = ""
        const offset = more ? s.hits.length : 0
        setTimeout(() => {
          s.loading = false
          s.loadingMore = false
          if (s.query.includes("fail")) {
            s.error = "Modrinth answered 503 Service Unavailable."
            if (!more) s.hits = []
            return
          }
          const page = searchAddons(s.query, s.filters.categories, offset, PAGE)
          s.hits = more ? [...s.hits, ...page.hits] : page.hits
          s.total = page.total
        }, 500)
      },
      toggle(ref: AddonRef, next: boolean) {
        const key = addonKey(ref)
        if (!next) {
          s.plan = { ...s.plan, items: s.plan.items.filter((i) => addonKey(i.ref) !== key) }
          return
        }
        const hit = s.hits.find((h) => addonKey(h.ref) === key)
        s.plan = {
          ...s.plan,
          items: [...s.plan.items, { ref: { provider: ref.provider, projectId: ref.id, versionId: "latest" }, name: hit?.title ?? ref.id, kind: "mod", reason: "selected", size: 400_000 + Math.round(Math.random() * 3_000_000) }],
        }
      },
      remove(ref: { provider: string; projectId: string }) {
        s.toggle({ provider: ref.provider, id: ref.projectId }, false)
      },
    })
    s.search()
    return s
  },
  template: `<div class="grid w-full gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
  <LpAddonBrowser
    v-model:query="query"
    v-model:filters="filters"
    class="max-h-[640px] overflow-auto pr-1"
    :hits="hits"
    :total="total"
    :loading="loading"
    :loading-more="loadingMore"
    :has-more="hits.length < total"
    :error="error"
    :categories="categories"
    :sorts="sorts"
    :planned="plan.items.map((i) => ({ provider: i.ref.provider, id: i.ref.projectId }))"
    infinite
    @update:query="search()"
    @update:filters="search()"
    @load-more="search(true)"
    @retry="search()"
    @toggle="toggle"
    @open="(r) => (opened = r.id)"
  />
  <div class="flex flex-col gap-2">
    <p class="text-xs text-muted">Opened: {{ opened || "—" }}</p>
    <LpAddonPlan :plan="plan" :name-of="names" compact @remove="remove" />
  </div>
</div>`,
} satisfies EntryDef
