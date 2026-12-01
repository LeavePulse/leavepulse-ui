import { reactive } from "vue"
import { LpActionFan, LpAvatarGroup, LpCard, LpIcon } from "../../../../src"
import type { EntryDef } from "../shared"

const people = ["Ada", "Linus", "Grace", "Ken", "Barbara", "Dennis"].map((name) => ({ name, identicon: true }))

export default {
  name: "Action fan",
  description:
    "A card's own actions, tucked into its corner until they are wanted: a game server's start, console and settings, a node's restart and stop.\n\n- Point at the card, or move focus into it: each round button travels out of the corner along an arc that follows the card's own corner curve, growing from nothing, on its own spring (`bounce`), `stagger` ms after the one before. Leaving folds them back in reverse.\n- `corner` picks the corner; `travel`, `offset`, `size` and `gap` shape the arc.\n- To the keyboard the fan is one Tab stop: focus opens it, the arrows walk the buttons, Enter runs one, Escape folds it and gives the focus back to the card.\n- On LpCard, LpServiceNode and LpInfraNode it is the `actions` prop (on a canvas node, `data.actions`); LpCard offers the same actions in its right-click menu.\n- Under reduced motion the buttons appear in place.",
  // A fan is about its host: the stage keeps the card around it, the knobs drive the fan.
  stage: "context",
  related: [
    { id: "radial-menu", description: "Actions around a button of their own, opened on purpose: a board's add button, a canvas's quick tools." },
    { id: "card", description: "LpCard takes the same list as `actions`, and puts it in its right-click menu as well." },
  ],
  components: { LpActionFan, LpAvatarGroup, LpCard, LpIcon },
  state: () => {
    const s = reactive({
      picked: "—",
      people,
      actions: [] as { id: string; label: string; icon: string; danger?: boolean; onSelect: () => void }[],
    })
    s.actions = [
      { id: "start", label: "Start", icon: "lucide:play", onSelect: () => (s.picked = "Start") },
      { id: "console", label: "Console", icon: "lucide:terminal", onSelect: () => (s.picked = "Console") },
      { id: "settings", label: "Settings", icon: "lucide:settings", onSelect: () => (s.picked = "Settings") },
      { id: "stop", label: "Stop", icon: "lucide:square", danger: true, onSelect: () => (s.picked = "Stop") },
    ]
    return s
  },
  template: `<div class="flex w-full max-w-lg flex-col items-center gap-2">
  <div class="p-16">
  <LpCard class="relative w-60" :menu-items="actions" menu-title="Survival">
    <div class="flex items-start gap-3">
      <span class="grid size-10 shrink-0 place-items-center rounded-control bg-brand-soft text-brand"><LpIcon name="lucide:server" :size="20" /></span>
      <div class="min-w-0">
        <p class="font-semibold text-ink">Survival</p>
        <p class="text-sm text-muted">18 / 40 players</p>
      </div>
    </div>
    <LpAvatarGroup class="mt-4" :items="people" :max="3" size="sm" />
    <LpActionFan :actions="actions" />
  </LpCard>
  </div>
  <p class="text-sm text-muted">Ran: <span class="font-medium text-ink">{{ picked }}</span></p>
</div>`,
  thumb: `<div class="flex h-36 w-60 items-end pb-3 pl-2">
  <div class="relative w-40 rounded-card border border-line bg-surface-raised p-3 shadow-panel">
    <div class="flex items-center gap-2">
      <span class="grid size-7 place-items-center rounded-control bg-brand-soft text-brand"><LpIcon name="lucide:server" :size="14" /></span>
      <div class="min-w-0"><p class="text-xs font-semibold text-ink">Survival</p><p class="truncate text-[10px] text-muted">18 / 40 players</p></div>
    </div>
    <LpAvatarGroup class="mt-2" :items="people" :max="3" size="xs" />
    <LpActionFan :actions="actions.slice(0, 3)" :open="true" :size="28" :gap="8" :offset="30" />
  </div>
</div>`,
} satisfies EntryDef
