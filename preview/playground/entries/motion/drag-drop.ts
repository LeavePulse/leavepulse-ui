import { reactive } from "vue"
import { LpAvatar, LpBadge } from "../../../../src"
import DragBoard from "../../DragBoard.vue"
import type { EntryDef } from "../shared"

export default {
  name: "Drag and drop",
  description:
    "Moving things between places by dragging them: a player to another team, a card to another column, a row back to the pool. `useDragDrop({ root, onDrop })` reads the page: what can be picked up carries `data-drag-key`, where it can land carries `data-drop-zone`, and a drop arrives as `(item, zone, from)`.\n\n- A mouse or pen starts after a few pixels, so a click on the item stays a click; a finger holds still first (HOLD_TO_DRAG_MS), so a swipe through the list still scrolls and the long press does not open the context menu.\n- A copy of the item follows the pointer; the item gets `data-drag-source`, the zone under the pointer `data-drop-over`, for styling with `data-[drop-over]:` and `data-[drag-source]:`.\n- Order: a zone with `data-drop-sort` (`=\"x\"` for a row) keeps its items in order: a line shows the gap under the pointer, the item can move within the zone, and the drop arrives with `{ before }` (the item it lands in front of, `null` for the end). Zones nest: when the inner zone refuses the item, the zone around it is asked.\n- `canDrop(item, zone)` refuses a zone (the full team here), and a drop on the zone the item came from is no drop: the copy glides back. Escape cancels.\n- Near the edge of the scrolling box the page scrolls on its own; buttons, links and fields inside an item never start a drag.\n- A drop the page shows by the next tick (move the item in local state, then save) animates: the item flies in from where it was let go and the items it pushed aside slide over.\n- Dragging is a shortcut: keep the same action in a menu or a button for the keyboard and screen readers.",
  components: { DragBoard, LpAvatar, LpBadge },
  state: () =>
    reactive({
      teams: { Radiant: ["Ada", "Linus", "Grace"], Dire: ["Ken", "Barbara"], Bench: ["Alan", "Margaret"] } as Record<string, string[]>,
    }),
  template: `<DragBoard v-model="teams" :limit="3" v-slot="{ dragging, over }" class="flex w-[40rem] max-w-full flex-col gap-3">
  <div class="grid gap-3 sm:grid-cols-3">
    <section
      v-for="(names, team) in teams"
      :key="team"
      :data-drop-zone="team"
      data-drop-sort
      class="flex min-h-44 flex-col gap-2 rounded-card border border-line p-3 transition-colors data-[drop-over]:border-brand data-[drop-over]:bg-brand-soft/40"
    >
      <p class="flex items-center justify-between text-sm font-medium text-ink">
        {{ team }}
        <LpBadge size="sm" :tone="team !== 'Bench' && names.length >= 3 ? 'success' : 'neutral'">
          {{ team === 'Bench' ? names.length : names.length + '/3' }}
        </LpBadge>
      </p>
      <div
        v-for="name in names"
        :key="name"
        :data-drag-key="name"
        class="flex cursor-grab items-center gap-2 rounded-control border border-line bg-surface px-2 py-1.5 text-sm text-ink data-[drag-source]:opacity-40"
      >
        <LpAvatar size="xs" :fallback="name.slice(0, 2)" />
        {{ name }}
      </div>
    </section>
  </div>
  <p class="text-xs text-muted">Dragging: {{ dragging ?? "nothing" }} · over: {{ over ?? "no zone" }}. A full team refuses a drop; Escape cancels.</p>
</DragBoard>`,
  thumb: `<div class="relative flex gap-3">
  <div class="flex w-28 flex-col gap-1.5 rounded-card border border-line p-2"><span class="text-[10px] font-semibold uppercase text-muted">Red</span><div class="flex items-center gap-2 rounded-control border border-line bg-surface-raised px-2 py-1.5 text-xs "><span class="size-4 rounded-full bg-brand/60" />Ana</div><div class="flex items-center gap-2 rounded-control border border-line bg-surface-raised px-2 py-1.5 text-xs "><span class="size-4 rounded-full bg-brand/60" />Bo</div></div>
  <div class="flex w-28 flex-col gap-1.5 rounded-card border border-dashed border-brand bg-brand-soft/40 p-2"><span class="text-[10px] font-semibold uppercase text-muted">Blue</span><div class="flex items-center gap-2 rounded-control border border-line bg-surface-raised px-2 py-1.5 text-xs "><span class="size-4 rounded-full bg-brand/60" />Kai</div><div class="h-7 rounded-control border border-dashed border-brand/60" /></div>
  <div class="absolute left-20 top-16 w-28 rotate-[-5deg] shadow-panel"><div class="flex items-center gap-2 rounded-control border border-line bg-surface-raised px-2 py-1.5 text-xs border-brand"><span class="size-4 rounded-full bg-brand/60" />Mia</div></div>
</div>`,
  thumbState: false,
} satisfies EntryDef
