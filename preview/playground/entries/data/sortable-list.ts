import { reactive } from "vue"
import { LpBadge, LpSortableList, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "SortableList",
  description:
    "A list put in order by dragging: pipeline steps, rules by priority, favourites, columns of a view.\n\n- `v-model` is the array; a drop writes the new order back and the rows that made room slide to their places.\n- Rows are picked up by the grip at the start (`handle`, on by default), so text, buttons and fields in a row keep working; `handle=false` makes the whole row the grip. A finger holds still first, so the list still scrolls.\n- Keyboard: Space or Enter on a grip picks the row up, ↑ ↓ (Home/End) move it, Space puts it down, Escape puts it back. Alt+↑/↓ moves the focused row in one go. Every step is read out to a screen reader.\n- `itemKey` for objects, `itemLabel` for what a screen reader calls a row; `@move(item, from, to)` after each move.\n- Right-click a row: Move to top / up / down / to bottom (the ends disabled where they are), then the app's own `itemMenu(item)` items.\n- Built on useDragDrop: the insertion line, the copy under the pointer and edge scrolling are its.",
  components: { LpSortableList, LpBadge, LpSwitch },
  state: () =>
    reactive({
      handle: true,
      steps: [
        { id: "build", name: "Build", tone: "neutral", note: "bun run build" },
        { id: "test", name: "Test", tone: "brand", note: "unit + browser" },
        { id: "scan", name: "Security scan", tone: "warning", note: "deps, secrets" },
        { id: "deploy", name: "Deploy", tone: "danger", note: "eu-central, us-east" },
        { id: "notify", name: "Notify", tone: "ok", note: "#releases" },
      ],
    }),
  template: `<div class="flex w-96 flex-col gap-3">
  <LpSwitch v-model="handle" label="Pick up by the grip only" />
  <LpSortableList
    v-model="steps"
    :item-key="(s) => s.id"
    :item-label="(s) => s.name"
    :handle="handle"
  >
    <template #default="{ item, index }">
      <div class="flex items-center gap-2">
        <span class="w-4 text-xs tabular-nums text-muted">{{ index + 1 }}</span>
        <span class="font-medium">{{ item.name }}</span>
        <LpBadge :tone="item.tone" size="sm" class="ms-auto">{{ item.note }}</LpBadge>
      </div>
    </template>
  </LpSortableList>
  <p class="text-xs text-muted">Order: {{ steps.map((s) => s.name).join(" → ") }}</p>
</div>`,
  thumb: `<LpSortableList :model-value="tOrder" class="w-56">
  <template #default="{ item }">{{ item }}</template>
</LpSortableList>`,
  thumbLoop: { every: 1400, frames: [{ tOrder: ["Build", "Test", "Deploy"] }, { tOrder: ["Build", "Deploy", "Test"] }, { tOrder: ["Deploy", "Build", "Test"] }] },
} satisfies EntryDef
