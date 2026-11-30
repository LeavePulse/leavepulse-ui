import { LpDelta } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Delta",
  description:
    "A change at a glance, for a table cell, a list row or a KPI card's corner: \"+12%\" in green, \"−30 ms\" in green when lower is better.\n\n- Sign, arrow and tone follow the value; a text value takes `trend`. `invert` makes down the good direction. The same rule as LpStat's (`deltaDirection`, `deltaTone`, `formatDelta` are exported for a cell of the app's own).\n- `variant=\"badge\"` (default) or `\"plain\"` text; `no-icon` drops the arrow.",
  components: { LpDelta },
  template: `<div class="flex flex-col gap-3 text-sm">
  <div class="flex items-center gap-3"><span class="w-28 text-muted">Players</span><LpDelta :value="12.4" suffix="%" /></div>
  <div class="flex items-center gap-3"><span class="w-28 text-muted">Revenue</span><LpDelta :value="-3.1" suffix="%" /></div>
  <div class="flex items-center gap-3"><span class="w-28 text-muted">Latency</span><LpDelta :value="-30" suffix=" ms" invert /></div>
  <div class="flex items-center gap-3"><span class="w-28 text-muted">Crashes</span><LpDelta :value="2" invert variant="plain" /></div>
  <div class="flex items-center gap-3"><span class="w-28 text-muted">Uptime</span><LpDelta :value="0" suffix="%" /></div>
</div>`,
  thumb: `<div class="flex flex-col items-start gap-2"><LpDelta :value="12.4" suffix="%" /><LpDelta :value="-30" suffix=" ms" invert /><LpDelta :value="-3.1" suffix="%" /></div>`,
} satisfies EntryDef
