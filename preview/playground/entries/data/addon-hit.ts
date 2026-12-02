import { reactive } from "vue"
import { LpAddonHit } from "../../../../src"
import { addonHits } from "../../support/addons"
import type { EntryDef } from "../shared"

export default {
  name: "AddonHit",
  description:
    "One add-on in a catalogue's results: logo (or two letters of its name), title and author, a two-line summary, downloads, followers and when it was updated, the side it runs on and a few categories, and the In plan toggle.\n\n- `variant`: `row` for a list, `card` for a grid.\n- `inPlan` presses the toggle (\"In plan\"); `busy` spins it while the app works.\n- Blocked (`distribution: \"blocked\"`, a CurseForge project that opted out): shown, but Add is off and says why in a tooltip on hover and on focus; the button stays a Tab stop.\n- Keyboard: Tab to it, Enter opens (`@open`), Space toggles (`@toggle`).\n- Menu: right-click or Shift+F10: Add / Remove, Details, Open source page (`@open-source`, else a new tab), Copy name, then `menuItems`.\n- `#actions` replaces the toggle with the app's own buttons.",
  components: { LpAddonHit },
  state: () => {
    const s = reactive({
      hits: [addonHits[0]!, addonHits[5]!, addonHits[3]!],
      planned: new Set<string>([addonHits[0]!.ref.id]),
      log: "",
      toggle(id: string, next: boolean) {
        if (next) s.planned.add(id)
        else s.planned.delete(id)
        s.log = `${next ? "added" : "removed"} ${id}`
      },
    })
    return s
  },
  template: `<div class="flex w-full max-w-2xl flex-col gap-4">
  <div class="flex flex-col gap-1">
    <LpAddonHit
      v-for="hit in hits"
      :key="hit.ref.id"
      :hit="hit"
      :in-plan="planned.has(hit.ref.id)"
      @toggle="(r, next) => toggle(r.id, next)"
      @open="(r) => (log = 'opened ' + r.id)"
    />
  </div>
  <div class="grid gap-2 sm:grid-cols-3">
    <LpAddonHit v-for="hit in hits" :key="'c' + hit.ref.id" variant="card" :hit="hit" :in-plan="planned.has(hit.ref.id)" @toggle="(r, next) => toggle(r.id, next)" />
  </div>
  <p class="text-xs text-muted">{{ log || "Click, press Enter or Space, or right-click a hit." }}</p>
</div>`,
  thumb: `<LpAddonHit class="w-80" :hit="hits[0]" in-plan />`,
} satisfies EntryDef
