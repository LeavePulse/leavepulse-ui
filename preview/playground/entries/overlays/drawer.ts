import { reactive } from "vue"
import { LpButton, LpDrawer, LpIcon, LpInput } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Drawer",
  description:
    "Drag-driven panel on vaul-vue: drag to dismiss with inertia, snap points, a grab handle and an optional scaled background.\n\n- Props: `direction`=top|bottom|left|right (`side`=left|right still works), `size`=sm…xl or `width`=\"…\", `snapPoints`, `dismissible`, `handleOnly`, `scaleBackground`, `closeThreshold`.\n- Sheets: a top or bottom sheet drags on the kit's gesture engine like a side drawer, shows its handle by default (`handle` false hides it) and closes past `closeThreshold` (0.25) or on a flick at release. With `snapPoints` it is as tall as the point it rests on: it rests on the nearest point, a flick moves one on, a tap on the handle steps through them. `fit` makes a sheet as tall as its content instead of its `size`; `:scroll-key=\"step\"` takes the body back to its top when the content is another one.\n- Dragging: interactive controls inside are excluded from the drag (`noDragControls`, on by default), so you can select text and use inputs; `noDragContent` makes the whole body non-draggable (handle and header only).\n- Resizing: `resizable` with `persist` remembers the width the user dragged to across visits (in the kit's storage, see usePersisted).\n- Guard: `guard` asks before closing when something would be lost, and while it is set the drawer closes by its button, the scrim or Escape, not by a swipe.",
  components: { LpDrawer, LpButton, LpInput, LpIcon },
  state: () => reactive({ side: false, sheet: false, snap: false, bare: false, q: "", note: "" }),
  template: `<div class="flex flex-wrap gap-2">
  <LpButton variant="outline" @click="side = true">Side panel</LpButton>
  <LpButton variant="outline" @click="sheet = true">Bottom sheet</LpButton>
  <LpButton variant="outline" @click="snap = true">Snap points</LpButton>

  <!-- Side drawer with a form: drag the input → text selects, drawer stays put. -->
  <LpDrawer v-model:open="side" direction="right" size="lg" resizable persist="preview-filters" :guard="note.trim() !== ''" title="Filters" description="Try dragging the input — it selects text instead of moving the drawer. Drag the left edge to resize: the width is remembered. Type a note and try to close.">
    <div class="flex flex-col gap-3">
      <LpInput v-model="q" placeholder="Search filters…" />
      <textarea v-model="note" rows="3" class="rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink outline-none" placeholder="A textarea you can drag-select in" />
      <p class="text-sm text-muted">The drawer still drags from blank space and the header.</p>
    </div>
  </LpDrawer>

  <!-- Headerless: aria-label names it for screen readers. -->
  <LpButton variant="outline" @click="bare = true">No header</LpButton>
  <LpDrawer v-model:open="bare" direction="left" size="sm" aria-label="Quick actions">
    <p class="text-sm text-muted">No title bar: aria-label names this drawer.</p>
  </LpDrawer>

  <!-- Mobile-style bottom sheet with a handle. -->
  <LpDrawer v-model:open="sheet" direction="bottom" size="sm" title="Bottom sheet">
    <p class="text-sm text-muted">Drag it down a quarter of the way, or flick it, to dismiss.</p>
  </LpDrawer>

  <!-- Multi-position sheet: snaps between 30% / 60% / 95%. -->
  <LpDrawer
    v-model:open="snap"
    direction="bottom"
    :snap-points="[0.3, 0.6, 0.95]"
    handle
    handle-only
    title="Snap points"
  >
    <div class="space-y-2 text-sm text-muted">
      <p v-for="i in 30" :key="i">Scrollable row {{ i }}: drag the handle to snap, or tap it.</p>
    </div>
  </LpDrawer>
</div>`,
  thumb: `<div class="relative h-36 w-72 overflow-hidden rounded-card border border-line bg-surface-soft">
  <div class="absolute inset-0 bg-black/30 transition-opacity duration-500" :class="tOpen ? '' : 'opacity-0'" />
  <div class="absolute inset-y-0 right-0 flex w-44 flex-col gap-2 border-l border-line bg-surface-raised p-3 shadow-panel transition-transform duration-500 ease-out" :class="tOpen ? '' : 'translate-x-full'">
    <div class="flex items-center justify-between"><span class="text-sm font-semibold text-ink">Filters</span><LpIcon name="lucide:x" :size="14" class="text-muted" /></div>
    <LpInput size="sm" placeholder="Search filters…" />
    <div class="h-2 w-3/4 rounded-pill bg-surface-soft" />
    <div class="h-2 w-1/2 rounded-pill bg-surface-soft" />
  </div>
</div>`,
  thumbLoop: { every: 1600, frames: [{ tOpen: true }, { tOpen: true }, { tOpen: false }] },
} satisfies EntryDef
