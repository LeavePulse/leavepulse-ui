import { reactive } from "vue"
import { LpCatalogItem } from "../../../../src"
import { demoExtensions } from "../../support/catalog"
import type { EntryDef } from "../shared"

const stats = (e: (typeof demoExtensions)[number]) => [
  { icon: "lucide:download", value: e.installs, label: "{count} installs" },
  { icon: "lucide:star", value: e.stars, label: "{count} stars" },
]

export default {
  name: "CatalogItem",
  description:
    "One entry of a catalogue to pick from (an app store, a plugin or theme marketplace, a template gallery): picture or two letters of the title, the title and who made it, a two-line summary, figures and when it was updated, tags, and the Add / Added toggle.\n\n- `variant`: `row` for a list, `card` for a grid.\n- `stats`: `{ icon, value, label }`; a number is shown compact (\"3.6M\"), the label (\"{count} installs\") is its tooltip and screen-reader text.\n- `selected` presses the toggle (\"Added\"); `busy` spins it while the app works.\n- `unavailable` (a reason): shown and readable, but Add is off and says why in a tooltip on hover and on focus; the button stays a Tab stop.\n- `#badges` adds the app's badges before the tags; `#actions` replaces the toggle.\n- Keyboard: Tab to it, Enter opens (`@open`), Space toggles (`@toggle`).\n- Menu: right-click or Shift+F10: Add / Remove, Open, Open page (with `href`), Copy name, then `menuItems`.",
  components: { LpCatalogItem },
  state: () => {
    const s = reactive({
      items: demoExtensions.slice(0, 4),
      picked: new Set<string>([demoExtensions[0]!.id]),
      log: "",
      stats,
      toggle(id: string, next: boolean) {
        if (next) s.picked.add(id)
        else s.picked.delete(id)
        s.log = `${next ? "added" : "removed"} ${id}`
      },
    })
    return s
  },
  template: `<div class="flex w-full max-w-2xl flex-col gap-4">
  <div class="flex flex-col gap-1">
    <LpCatalogItem
      v-for="e in items"
      :key="e.id"
      :title="e.title"
      :byline="e.author"
      :summary="e.summary"
      :stats="stats(e)"
      :updated-at="e.updatedAt"
      :tags="e.tags"
      :unavailable="e.unavailable"
      href="https://example.com"
      :selected="picked.has(e.id)"
      @toggle="(next) => toggle(e.id, next)"
      @open="log = 'opened ' + e.id"
    />
  </div>
  <div class="grid gap-2 sm:grid-cols-3">
    <LpCatalogItem v-for="e in items.slice(0, 3)" :key="'c' + e.id" variant="card" :title="e.title" :byline="e.author" :summary="e.summary" :stats="stats(e)" :tags="e.tags" :selected="picked.has(e.id)" @toggle="(next) => toggle(e.id, next)" />
  </div>
  <p class="text-xs text-muted">{{ log || "Click, press Enter or Space, or right-click an entry." }}</p>
</div>`,
  thumb: `<LpCatalogItem class="w-80" :title="items[0].title" :byline="items[0].author" :summary="items[0].summary" :stats="stats(items[0])" selected />`,
} satisfies EntryDef
