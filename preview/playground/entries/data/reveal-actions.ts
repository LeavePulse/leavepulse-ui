import { reactive } from "vue"
import { LpRevealActions } from "../../../../src"
import type { EntryDef } from "../shared"
import { scene } from "../../support/scenes"

const valley = scene(["#7cc4f2", "#d8eef9"], "#5d8a6e", "#2f5a43", "#fff6c9")
const canyon = scene(["#f4a36c", "#fbd6a8"], "#b5653f", "#6e3622", "#fff1d6")
const night = scene(["#20264a", "#4b3b7a"], "#2c2a52", "#15142c", "#e9e6ff")

export default {
  name: "Reveal actions",
  description:
    "A picture (or any block) with its quick actions underneath: point at it and the content moves aside inside its own frame, the actions filling the strip it uncovered, tiles sharing it out evenly, each an icon over its name (`showLabels`; off, the name is a tip), or `variant=\"buttons\"` for round icon buttons, `thickness` deep, on the side the pointer came in from.\n\n- `mode`: `slide` moves the content over, the frame cutting it off; `squeeze` shrinks it away from the actions so all of it stays in view.\n- `side`: `auto` (the edge the pointer entered by), `auto-x` / `auto-y` (only those edges), or a fixed `start`, `end`, `top`, `bottom`.\n- `trigger=\"press\"` opens it on a click, from the edge nearest the click; a click outside closes it.\n- One spring moves it: under the spring look it rings a little (`bounce`), under the default look it lands, under a stepped look it is there at once. The buttons come in `stagger` ms apart.\n- Touch: swipe the content aside; past half, or flicked, it stays open.\n- Keyboard: one Tab stop; focus opens it, Enter or an arrow steps into the actions, Escape closes. Right-click lists the same actions.",
  related: [
    { id: "action-fan", description: "Actions out of a card's corner along an arc, leaving the card where it is." },
    { id: "image-accordion", description: "Several pictures in a row; the pointed one widens." },
  ],
  components: { LpRevealActions },
  state: () => {
    const s = reactive({
      ran: "—",
      valley,
      canyon,
      night,
      actions: [] as { id: string; label: string; icon: string; danger?: boolean; onSelect: () => void }[],
    })
    s.actions = [
      { id: "open", label: "Open", icon: "lucide:maximize-2", onSelect: () => (s.ran = "Open") },
      { id: "download", label: "Download", icon: "lucide:download", onSelect: () => (s.ran = "Download") },
      { id: "delete", label: "Delete", icon: "lucide:trash-2", danger: true, onSelect: () => (s.ran = "Delete") },
    ]
    return s
  },
  template: `<div class="flex w-full max-w-3xl flex-col items-center gap-6">
  <div class="grid w-full gap-6 sm:grid-cols-2">
    <div class="flex flex-col gap-2">
      <LpRevealActions :actions="actions" menu-title="Survival" class="aspect-[4/3] w-full">
        <img :src="valley" alt="Survival, a green valley" class="size-full object-cover" draggable="false" />
      </LpRevealActions>
      <span class="text-xs text-muted">slide · from any edge</span>
    </div>
    <div class="flex flex-col gap-2">
      <LpRevealActions :actions="actions" mode="squeeze" side="auto-x" menu-title="Canyon" class="aspect-[4/3] w-full">
        <img :src="canyon" alt="Desert canyon at dusk" class="size-full object-cover" draggable="false" />
      </LpRevealActions>
      <span class="text-xs text-muted">squeeze · left or right</span>
    </div>
    <div class="flex flex-col gap-2">
      <LpRevealActions :actions="actions" side="bottom" trigger="press" menu-title="Night run" class="aspect-[4/3] w-full">
        <img :src="night" alt="A night over the mountains" class="size-full object-cover" draggable="false" />
      </LpRevealActions>
      <span class="text-xs text-muted">press · bottom</span>
    </div>
    <div class="flex flex-col gap-2">
      <LpRevealActions :actions="actions" variant="buttons" side="start" menu-title="Survival" class="aspect-[4/3] w-full">
        <img :src="valley" alt="Survival, a green valley" class="size-full object-cover" draggable="false" />
      </LpRevealActions>
      <span class="text-xs text-muted">buttons · start</span>
    </div>
  </div>
  <p class="text-sm text-muted">Ran: <span class="font-medium text-ink">{{ ran }}</span></p>
</div>`,
  thumb: `<div class="w-56">
  <LpRevealActions :actions="actions" side="end" :open="true" :thickness="60" class="aspect-[4/3] w-full">
    <img :src="valley" alt="" class="size-full object-cover" />
  </LpRevealActions>
</div>`,
} satisfies EntryDef
