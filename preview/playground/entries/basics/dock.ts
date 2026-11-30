import { reactive } from "vue"
import { LpDock, LpSwitch } from "../../../../src"
import { dockItems } from "../../support/layout"
import type { EntryDef } from "../shared"

export default {
  name: "Dock",
  description:
    "A bar of icon buttons that swell under the mouse, the neighbours less with distance, for aiming at small targets in a dense quick bar (the launcher's apps, instances, tools).\n\n- Touch, pen and reduced motion get plain buttons at rest size.\n- Performance: sizes are springs stepped per frame and written straight to the elements, so moving the pointer costs no re-render.\n- Keyboard: one Tab stop with arrow keys inside; the focused icon swells too.\n- Labels sit in tooltips that also name the buttons; a dot marks the ids in `active`.\n- `orientation=\"vertical\"` for a side bar; `focusAt` drives the swell from outside for demos and tours.",
  components: { LpDock, LpSwitch },
  state: () =>
    reactive({
      items: dockItems,
      running: ["home", "servers"],
      vertical: false,
      picked: "",
    }),
  template: `<div class="flex flex-col items-center gap-4">
  <LpSwitch v-model="vertical" label="Vertical" />
  <div class="flex h-80 items-center justify-center">
    <LpDock
      :items="items"
      :active="running"
      :orientation="vertical ? 'vertical' : 'horizontal'"
      @select="(id) => { picked = id; running = running.includes(id) ? running.filter((r) => r !== id) : [...running, id] }"
    />
  </div>
  <p class="text-sm text-muted">Selected: {{ picked || 'nothing yet' }}</p>
</div>`,
  thumb: `<div class="flex h-28 items-end">
  <LpDock :items="items" :active="['home', 'servers']" :size="30" :magnify="48" :reach="90" :focus-at="tAt" />
</div>`,
  thumbLoop: {
    every: 700,
    frames: [{ tAt: null }, { tAt: 20 }, { tAt: 60 }, { tAt: 100 }, { tAt: 140 }, { tAt: 180 }, { tAt: 220 }, { tAt: null }],
  },
} satisfies EntryDef
