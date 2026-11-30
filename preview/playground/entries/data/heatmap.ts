import { LpHeatmap } from "../../../../src"
import type { EntryDef } from "../shared"

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const hours = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"))
const values = days.map((_, d) => hours.map((_, h) => {
  const evening = Math.exp(-((h - 20) ** 2) / 18) * (d >= 5 ? 48 : 34)
  const day = Math.exp(-((h - 14) ** 2) / 30) * (d >= 5 ? 30 : 12)
  return Math.round(evening + day + (h + d) % 3)
}))

export default {
  name: "Heatmap",
  description:
    "Values on a grid as shades: players online by hour × weekday, incidents a day, requests per node per hour. Where the busy hours are reads at a glance.\n\n- `values[row][column]` (`null` is no data, an outlined empty cell); shades run from the surface to `tone` between `min` and `max` (the data's range unless given), in `steps` levels with a legend.\n- `column-label-every` thins long axes (every 3rd hour). A table to a screen reader, each cell \"row, column: value\", the same as the tooltip.",
  components: { LpHeatmap },
  state: () => ({ days, hours, values }),
  template: `<LpHeatmap :rows="days" :columns="hours" :values="values" :format="(v) => v + ' players'" :column-label-every="3" caption="Players online by hour" />`,
  thumbState: false,
  thumb: `<div class="grid grid-cols-12 gap-[3px]"><span v-for="i in 60" :key="i" class="size-3 rounded-[2px]" :style="{ background: 'color-mix(in oklab, var(--color-brand) ' + ((i * 37) % 90 + 10) + '%, var(--color-surface-soft))' }" /></div>`,
} satisfies EntryDef
