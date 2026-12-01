import { LpShareBar } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "ShareBar",
  description:
    "Where the whole went: one bar of parts adding up to 100% (time by activity, players by version, disk by world), with a legend naming each part, its amount and its share. LpQuota stacks against a limit; this one has none, and both draw the same bar.\n\n- `parts`: `{ label, value, tone? }`; untoned parts take the chart palette in order.\n- Hovering a part on the bar or in the legend lights it and dims the rest.\n- `format` writes the amounts, `sort` puts the largest first, `hideLegend` leaves a bare bar (still read out as a list).",
  components: { LpShareBar },
  template: `<div class="flex w-full max-w-md flex-col gap-6">
  <LpShareBar label="Where the session went" :parts="[{ label: 'Building', value: 74 }, { label: 'Mining', value: 41 }, { label: 'Chat', value: 18 }, { label: 'AFK', value: 9, tone: 'neutral' }]" :format="(m) => m + ' min'" />
  <LpShareBar label="Players by version" sort :parts="[{ label: '1.21', value: 412 }, { label: '1.20', value: 1380 }, { label: '1.19', value: 96 }]" />
</div>`,
  thumb: `<LpShareBar class="w-64" :parts="[{ label: 'Building', value: 74 }, { label: 'Mining', value: 41 }, { label: 'Chat', value: 18 }]" :animate-on-mount="false" />`,
} satisfies EntryDef
