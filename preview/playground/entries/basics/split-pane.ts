import { reactive } from "vue"
import { LpSplitPane } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "SplitPane",
  description:
    "Two panes with a divider dragged between them: a list and its detail, code and its preview. Nest one in a pane for three.\n\n- `v-model` is the start pane's share in percent (unbound, it keeps its own from `defaultSize`); `persist` remembers it.\n- `min`/`max` bound it. `collapsible` lets the start pane fold away: double-click the divider or press Enter on it, and it comes back to where it was; dragging well below `min` snaps it shut.\n- It resists as it nears `min`: within the last `resistance` percent (default 8, 0..30) a drag gives ever less ground. Pulled past half of `min`, a collapsible pane lets go and folds on a spring (bounce 30), with the kit's `close` sound; dragging back out unfolds it (`open`).\n- The divider is a separator to the keyboard: arrows 2% (Shift 10%), Home/End to the bounds. Follows the reading direction.\n- Right-click the divider: Reset size, and Collapse/Expand when `collapsible`.\n- `direction=\"vertical\"` stacks the panes.",
  components: { LpSplitPane },
  state: () => reactive({ left: 30, top: 60 }),
  template: `<div class="flex w-[40rem] max-w-full flex-col gap-2">
  <LpSplitPane v-model="left" :min="18" :max="60" collapsible persist="preview-mail" class="h-72 rounded-card border border-line bg-surface-raised">
    <template #start>
      <ul class="flex flex-col p-2 text-sm">
        <li v-for="n in 8" :key="n" class="truncate rounded-control px-2 py-1.5" :class="n === 2 ? 'bg-brand/15 text-brand' : 'text-muted-strong'">Message {{ n }}</li>
      </ul>
    </template>
    <template #end>
      <LpSplitPane v-model="top" direction="vertical" :min="25" :max="85" class="h-full">
        <template #start><div class="p-4 text-sm">Message 2 — the body reads here.</div></template>
        <template #end><div class="p-4 text-xs text-muted">Reply box</div></template>
      </LpSplitPane>
    </template>
  </LpSplitPane>
  <p class="text-xs text-muted">list {{ Math.round(left) }}% · body {{ Math.round(top) }}% · drag the side divider toward 18% and feel it hold, then past it to fold the list</p>
</div>`,
  thumb: `<LpSplitPane :model-value="tLeft" class="h-32 w-64 rounded-card border border-line bg-surface-raised">
  <template #start><div class="p-2 text-xs text-muted">List</div></template>
  <template #end><div class="p-2 text-xs">Detail</div></template>
</LpSplitPane>`,
  thumbLoop: { every: 1300, frames: [{ tLeft: 35 }, { tLeft: 55 }, { tLeft: 25 }] },
} satisfies EntryDef
