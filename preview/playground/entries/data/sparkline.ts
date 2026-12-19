import { reactive } from "vue"
import { LpBadge, LpSparkline, LpStat, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Sparkline",
  description:
    "A trend with no axes — sized for a table cell or a stat tile. Measures nothing and holds no state, so a page can carry dozens. `loading` holds the line's box with a pulsing band, then the line draws itself in. `bars` draws a bar per reading from 0, for counts per bucket where a line between gappy counts reads as a trend that is not there. `width=\"full\"` fills the parent's width (a card, a panel on a phone), measured, so the end dot stays round at any width.",
  components: { LpSparkline, LpStat, LpBadge, LpSwitch },
  state: () =>
    reactive({
      loading: false,
      hosts: [
        { name: "app-vps-1", load: [0.4, 0.5, 0.4, 0.6, 0.5, 0.7, 0.6, 0.8, 1.1, 0.9, 1.0, 1.2], now: "1.24", tone: "brand", up: true },
        { name: "data-vps", load: [2.1, 2.0, 2.2, 1.9, 2.1, 2.0, 2.2, 2.1, 2.0, 2.1, 2.2, 2.0], now: "2.02", tone: "brand", up: true },
        { name: "proxy-vps-1", load: [0.2, 0.2, 0.3, 0.2, 1.9, 3.4, 3.9, 3.2, 1.1, 0.4, 0.3, 0.2], now: "0.21", tone: "accent", up: true },
        { name: "edge-vps-2", load: [1.2, 1.4, 1.9, 2.2, 2.8, 3.1, 3.6, 4.0, 4.4, 4.9, 5.2, 5.8], now: "5.81", tone: "danger", up: true },
        { name: "old-vps", load: [null, null, null, null, null, null, null, null, null, null, null, null], now: "—", tone: "muted", up: false },
      ],
      revenue: [18, 22, 19, 26, 31, 28, 35, 42, 39, 48, 52, 61],
      errors: [1, 0, 2, 1, 4, 12, 8, 3, 2, 1, 1, 0],
    }),
  template: `<div class="flex w-full max-w-2xl flex-col gap-8">
  <label class="flex items-center gap-2 text-sm text-muted"><LpSwitch v-model="loading" /> Loading</label>
  <div class="flex items-center gap-3 text-sm text-muted">Crashes a day <LpSparkline :data="[0, 2, 0, 0, 1, 5, 0, 0, 3, 0, 1, 0, 0, 2]" bars tone="danger" :width="120" /></div>
  <!-- In a stat tile: the delta says how much, the shape says how. -->
  <div class="-mt-4 flex flex-wrap gap-10 max-sm:justify-center">
    <LpStat label="Revenue" :value="61200" prefix="€" compact :delta="12.5" delta-suffix="%" :loading="loading">
      <template #trend>
        <LpSparkline :data="revenue" area show-last :width="96" :loading="loading" />
      </template>
    </LpStat>
    <LpStat label="Errors" value="0" :delta="-100" delta-suffix="%" invert-trend :loading="loading">
      <template #trend>
        <LpSparkline :data="errors" tone="danger" :width="96" :loading="loading" />
      </template>
    </LpStat>
  </div>

  <!-- Full width: the card decides how wide the trend is. -->
  <div class="flex flex-col gap-2 rounded-card border border-line p-4">
    <div class="flex items-baseline justify-between text-sm"><span class="text-muted">Traffic, last hour</span><span class="font-mono tabular-nums text-ink">48 MB/s</span></div>
    <LpSparkline :data="revenue" width="full" :height="48" area show-last :loading="loading" />
  </div>

  <!-- In a list: one row per machine, the trend inline with the number. -->
  <div class="flex flex-col divide-y divide-line rounded-card border border-line">
    <div v-for="h in hosts" :key="h.name" class="flex items-center gap-4 px-4 py-2.5">
      <span class="w-24 shrink-0 truncate sm:w-32 font-mono text-sm text-ink">{{ h.name }}</span>
      <span class="w-14 shrink-0 text-right font-mono text-sm tabular-nums text-muted-strong">{{ h.now }}</span>
      <LpSparkline :data="h.load" :tone="h.tone" show-last :loading="loading" />
      <LpBadge :tone="h.up ? 'success' : 'neutral'" class="ml-auto">
        {{ h.up ? 'online' : 'offline' }}
      </LpBadge>
    </div>
  </div>

  <p class="text-xs text-muted">
    Same number, different story: proxy-vps-1 spiked and recovered, edge-vps-2 is
    climbing. A bar or a bare figure shows neither.
  </p>
</div>`,
  thumb: `<div class="flex w-72 flex-col divide-y divide-line rounded-card border border-line">
  <div v-for="h in hosts.slice(1, 4)" :key="h.name" class="flex items-center gap-3 px-3 py-1.5">
    <span class="w-24 shrink-0 truncate font-mono text-xs text-ink">{{ h.name }}</span>
    <LpSparkline :data="[...h.load, ...[...h.load].reverse()].slice(tShift, tShift + 12)" :tone="h.tone" :width="80" :height="22" show-last />
    <span class="ml-auto font-mono text-xs tabular-nums text-muted-strong">{{ h.now }}</span>
  </div>
</div>`,
  thumbLoop: { every: 2000, frames: [{ tShift: 0 }, { tShift: 2 }, { tShift: 4 }, { tShift: 6 }] },
} satisfies EntryDef
