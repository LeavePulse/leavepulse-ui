import { reactive } from "vue"
import { LpBottomNav } from "../../../../src"
import type { EntryDef } from "../shared"

const pages = [
  { id: "home", label: "Home", icon: "lucide:house" },
  { id: "alerts", label: "Alerts", icon: "lucide:bell", badge: 3 },
  { id: "servers", label: "Servers", icon: "lucide:server" },
  { id: "me", label: "Profile", icon: "lucide:user" },
]

export default {
  name: "Bottom nav",
  description:
    "A phone app's bottom navigation: the main pages as real links (or buttons that emit `select`), the current one marked, and `more` last for everything else.\n\n- `pill=\"slide\"` (the default): icon over label for every page, a bar along the top edge flies to the current one.\n- `pill=\"jelly\"` (the default under the soft look): the pages show as icons, the current one opens to show its label beside its icon, and a light tile under it stretches over the old and new page, front edge first, then lands with a small wobble. The tile follows the opening label as it goes.\n- Under reduced motion the tile and the label land at once.",
  components: { LpBottomNav },
  state: () => reactive({ page: "home", pages }),
  template: `<div class="flex flex-col gap-4">
  <div class="flex h-40 w-[360px] max-w-full flex-col overflow-hidden rounded-card border border-line">
    <div class="flex-1 p-3 text-sm text-muted">Page: {{ page }}</div>
    <LpBottomNav :model-value="page" :items="pages" more @select="(item) => (page = item.id)" />
  </div>
  <div class="flex h-40 w-[360px] max-w-full flex-col overflow-hidden rounded-card border border-line">
    <div class="flex-1 p-3 text-sm text-muted">pill="jelly"</div>
    <LpBottomNav :model-value="page" :items="pages" pill="jelly" more @select="(item) => (page = item.id)" />
  </div>
</div>`,
  thumb: `<div class="w-72 overflow-hidden rounded-card border border-line">
  <LpBottomNav :model-value="tPage" :items="pages" pill="jelly" />
</div>`,
  thumbLoop: { every: 1600, frames: [{ tPage: "alerts" }, { tPage: "me" }, { tPage: "servers" }, { tPage: "home" }] },
} satisfies EntryDef
