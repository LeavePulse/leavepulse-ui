import { defineComponent, reactive, shallowRef } from "vue"
import { LpChecklist, LpDataList, LpObjectRow, LpScrollArea, LpSwitch, LpTable, useVirtualRows } from "../../../../src"
import type { EntryDef } from "../shared"

const APPS = ["Atlas", "Beacon", "Cinder", "Drift", "Ember", "Flux", "Grove", "Harbor", "Ion", "Juniper", "Kestrel", "Lumen"]
const ICONS = ["lucide:map", "lucide:radio", "lucide:flame", "lucide:wind", "lucide:sparkles", "lucide:zap", "lucide:trees", "lucide:anchor", "lucide:atom", "lucide:leaf", "lucide:bird", "lucide:sun"]

const apps = Array.from({ length: 240 }, (_, i) => ({
  id: `app-${i}`,
  name: `${APPS[i % APPS.length]} ${Math.floor(i / APPS.length) + 1}`,
  icon: ICONS[i % ICONS.length]!,
  size: `${((i * 37) % 900) + 12} MB`,
}))

const AppList = defineComponent({
  components: { LpObjectRow, LpSwitch },
  setup() {
    const list = shallowRef<HTMLElement | null>(null)
    const allowed = reactive(new Set(apps.filter((_, i) => i % 3 === 0).map((app) => app.id)))
    const rows = useVirtualRows({ count: apps.length, key: (i) => apps[i]!.id, rowHeight: 56, list })
    const toggle = (id: string, on: boolean) => (on ? allowed.add(id) : allowed.delete(id))
    return { apps, list, allowed, rows, toggle }
  },
  template: `<div class="h-80 overflow-y-auto rounded-card border border-line bg-surface" data-testid="apps">
  <div ref="list">
    <div v-if="rows.range.value.before" :style="{ height: rows.range.value.before + 'px' }" />
    <LpObjectRow
      v-for="{ i, app } in rows.rows.value.map((i) => ({ i, app: apps[i] }))"
      :key="app.id"
      v-bind="rows.rowAttrs(i)"
      :icon="app.icon"
      :title="app.name"
      :sub="app.size"
    >
      <template #trailing>
        <LpSwitch :model-value="allowed.has(app.id)" :aria-label="'Route ' + app.name" @update:model-value="(on) => toggle(app.id, on)" />
      </template>
    </LpObjectRow>
    <div v-if="rows.range.value.after" :style="{ height: rows.range.value.after + 'px' }" />
  </div>
</div>`,
})

export default {
  name: "Virtual rows",
  description:
    "Long lists draw only the rows in view, with spacers for the rest: a thousand rows cost what a screen of them costs. The same props on LpTable (its `table` and `list` layouts), LpDataList and LpChecklist:\n\n- `virtual-row-height`: every row is exactly this tall in px. Nothing is measured.\n- `virtual-estimate`: rows are about this tall and are measured as they are drawn (a ResizeObserver), remembered by key, so a removed row does not hand its height to another. While rows above the view settle to their real height the scroll position moves with them, so the row you look at stays put.\n- `virtual-overscan`: rows drawn beyond each edge of the view (6).\n\nThe list scrolls in its nearest scrolling ancestor (an LpScrollArea, any `overflow: auto` box) or the page; LpTable's `table` layout keeps its own scroll area. Rows do not fade in or slide while windowed. LpChecklist turns into one Tab stop with arrow keys, Home and End, which bring the next step into view.\n\nFor a list of your own, `useVirtualRows({ count, key, rowHeight | estimate, list })` gives `rows` (the indices to draw: the window and the row holding focus, which stays drawn when scrolled away), `range` (`before` and `after` for the spacers), `rowAttrs(index)` for each drawn row and `scrollToIndex(index)`: the 240 apps below are LpObjectRow lines with a switch.",
  components: { LpChecklist, LpDataList, LpScrollArea, LpTable, AppList },
  state: () =>
    reactive({
      done: ["step-0", "step-2"],
      steps: Array.from({ length: 1000 }, (_, i) => ({
        id: `step-${i}`,
        label: `Step ${i + 1}: ${["Check the backup", "Rotate the key", "Review the access list", "Update the agent"][i % 4]}`,
        description: i % 5 === 0 ? "A longer note that wraps onto a second line on a narrow card, so this step is taller than the rest." : undefined,
      })),
      facts: Array.from({ length: 1000 }, (_, i) => ({
        key: `fact-${i}`,
        label: `node_${String(i).padStart(4, "0")}`,
        value: i % 7 === 0 ? "A value long enough to wrap over two lines in this narrow column, which the list measures" : `10.0.${i >> 8}.${i & 255}`,
        mono: i % 7 !== 0,
      })),
      columns: [
        { key: "name", label: "Server", sortable: true },
        { key: "region", label: "Region" },
        { key: "cpu", label: "CPU", align: "right" },
      ],
      servers: Array.from({ length: 1000 }, (_, i) => ({ name: `srv-${String(i).padStart(4, "0")}`, region: ["Kyiv", "Warsaw", "Frankfurt"][i % 3], cpu: `${(i * 13) % 100}%` })),
    }),
  template: `<div class="grid w-full max-w-5xl gap-6 md:grid-cols-2">
  <section class="flex flex-col gap-2">
    <h4 class="text-sm font-medium">LpChecklist, 1000 steps, measured</h4>
    <LpChecklist v-model="done" :items="steps" title="Maintenance" :virtual-estimate="36" class="max-h-96 overflow-y-auto" data-testid="steps" />
  </section>
  <section class="flex flex-col gap-2">
    <h4 class="text-sm font-medium">LpDataList, 1000 rows, measured</h4>
    <LpScrollArea class="h-96 rounded-card border border-line bg-surface px-4" data-testid="facts">
      <LpDataList :items="facts" divided :virtual-estimate="41" />
    </LpScrollArea>
  </section>
  <section class="flex flex-col gap-2">
    <h4 class="text-sm font-medium">useVirtualRows with LpObjectRow, 240 apps</h4>
    <AppList />
  </section>
  <section class="flex flex-col gap-2">
    <h4 class="text-sm font-medium">LpTable list layout, 1000 rows</h4>
    <div class="h-80 overflow-y-auto" data-testid="servers">
      <LpTable :columns="columns" :rows="servers" row-key="name" layout="list" :virtual-row-height="56" />
    </div>
  </section>
</div>`,
  thumbState: false,
  thumb: `<div class="w-56 rounded-card border border-line bg-surface p-2 text-xs">
  <div v-for="n in 4" :key="n" class="flex items-center justify-between border-b border-line/60 py-1.5 last:border-0"><span>Row {{ 480 + n }}</span><span class="text-muted">of 1000</span></div>
</div>`,
} satisfies EntryDef
