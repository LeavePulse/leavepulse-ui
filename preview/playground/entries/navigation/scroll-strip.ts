import { reactive } from "vue"
import { LpScrollStrip } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Scroll strip",
  description:
    "A row that scrolls sideways and can be reached with any input: branch pills, chips, a filmstrip. LpTabs uses it for an overflowing tab row.\n\n- Wheel: a vertical wheel scrolls the row while it can still move that way; at either end the page scrolls on. A sideways wheel or touchpad stays the browser's.\n- Drag: a mouse or pen drags the row, coasting on release; a press that stays within a few pixels still clicks the item under it, and a drag does not.\n- Edges: an edge with items beyond it fades, and on a mouse a hover shows a previous or next button on that side (`buttons`: `auto`, `true`, `false`).\n- Keyboard: the focused item scrolls into view within the row only.\n- Touch keeps native scrolling and any scroll snap set through `content-class` (the second row snaps).\n- `useScrollStrip(el)` gives an existing scroller the same wheel, drag and focus behaviour, with `atStart`, `atEnd` and `overflowing` for fades of its own.",
  components: { LpScrollStrip },
  state: () => reactive({ picked: "main", branches: ["main", "release/0.93", "feature/gestures", "feature/scroll-strip", "fix/drawer-edge", "chore/deps", "docs/readme", "experiment/shader", "hotfix/login", "refactor/table"] }),
  template: `<div class="flex w-full max-w-md flex-col gap-4">
  <LpScrollStrip content-class="gap-2 py-1" aria-label="Branches">
    <button
      v-for="b in branches"
      :key="b"
      type="button"
      class="shrink-0 rounded-pill border px-3 py-1 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring"
      :class="picked === b ? 'border-brand/40 bg-brand/12 text-brand' : 'border-line text-muted hover:text-ink'"
      @click="picked = b"
    >{{ b }}</button>
  </LpScrollStrip>
  <LpScrollStrip content-class="snap-x snap-mandatory gap-3" :buttons="true">
    <div v-for="n in 8" :key="n" class="grid h-24 w-40 shrink-0 snap-start place-items-center rounded-card border border-line bg-surface-soft text-sm text-muted">Card {{ n }}</div>
  </LpScrollStrip>
  <p class="text-sm text-muted">Picked: {{ picked }}</p>
</div>`,
  thumb: `<LpScrollStrip class="w-64" content-class="gap-2 py-1" :buttons="false">
  <span v-for="b in branches" :key="b" class="shrink-0 rounded-pill border border-line px-3 py-1 text-sm text-muted">{{ b }}</span>
</LpScrollStrip>`,
} satisfies EntryDef
