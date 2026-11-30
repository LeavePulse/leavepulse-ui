import { reactive } from "vue"
import { LpCategoryBar, LpSlider } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Category bar",
  description:
    "A straight bar cut into bands with a marker at the value: TPS against red, amber and green, RAM headroom, ping. Fits a table cell or a KPI card where a dial would be too big.\n\n- `bands` run from `min` up, each to its `to`, in a tone or any colour; the band the value is in stays bright, the others dim.\n- A meter to a screen reader: value plus the band's `label`. `showLabels` prints the edges under the bar.",
  components: { LpCategoryBar, LpSlider },
  state: () =>
    reactive({
      tps: 17.4,
      tpsBands: [
        { to: 12, tone: "danger", label: "lagging" },
        { to: 18, tone: "warning", label: "strained" },
        { to: 20, tone: "success", label: "healthy" },
      ],
      ping: 64,
      pingBands: [
        { to: 50, tone: "success", label: "good" },
        { to: 120, tone: "warning", label: "fair" },
        { to: 300, tone: "danger", label: "poor" },
      ],
    }),
  template: `<div class="flex w-80 flex-col gap-6">
  <div class="flex flex-col gap-2"><div class="flex justify-between text-sm"><span>TPS</span><span class="tabular-nums">{{ tps }}</span></div><LpCategoryBar :value="tps" :bands="tpsBands" label="TPS" show-labels /></div>
  <LpSlider v-model="tps" :min="0" :max="20" :step="0.1" aria-label="TPS value" />
  <div class="flex flex-col gap-2"><div class="flex justify-between text-sm"><span>Ping</span><span class="tabular-nums">{{ ping }} ms</span></div><LpCategoryBar :value="ping" :bands="pingBands" label="Ping" :format="(v) => v + ''" show-labels /></div>
</div>`,
  thumbState: false,
  thumb: `<div class="w-56"><div class="relative h-2"><div class="flex h-full gap-0.5 overflow-hidden rounded-full"><span class="h-full w-[60%] bg-danger/35" /><span class="h-full w-[30%] bg-accent" /><span class="h-full w-[10%] bg-action/35" /></div><span class="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent" style="left: 84%" /></div></div>`,
} satisfies EntryDef
