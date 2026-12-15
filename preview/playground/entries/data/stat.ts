import { reactive } from "vue"
import { LpStat, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Stat",
  description:
    "Metric tile: label, mono value, hint, and an optional delta/trend badge. Numeric delta auto-derives direction & sign; invertTrend flips colours for \"lower is better\" metrics (latency, errors). `loading` pulses the value and the delta inside their own type size, so the tile is the same height loading and loaded and a KPI row does not move when the figures land. `variant=\"tile\"` sets it on the inset fill (12px label, 28px figure in the UI font, the delta under it), the default inside an LpStatGroup.",
  components: { LpStat, LpSwitch },
  state: () => reactive({ loading: false }),
  template: `<div class="flex w-full flex-col gap-4">
  <label class="flex items-center gap-2 text-sm text-muted"><LpSwitch v-model="loading" /> Loading</label>
  <div class="grid w-full grid-cols-1 gap-6 sm:grid-cols-2">
    <LpStat online label="Servers online" value="43" hint="Responding now." :loading="loading" />
    <LpStat label="Revenue" value="€8,420" :delta="12.4" delta-suffix="%" hint="vs last week" :loading="loading" />
    <LpStat label="Avg latency" value="48 ms" :delta="-6" invert-trend hint="lower is better" :loading="loading" />
    <LpStat label="Signups" :value="312" delta="+18%" :loading="loading" />
  </div>
  <div class="grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
    <LpStat variant="tile" icon="lucide:clock" label="This week" value="14 h" :delta="2.5" delta-suffix=" h" hint="Norm 16 h" :loading="loading" />
    <LpStat variant="tile" label="Daily average" value="2 h 6 min" :loading="loading" />
    <LpStat variant="tile" label="Best day" value="Thursday" hint="4 h 40 min" :loading="loading" />
  </div>
</div>`,
  thumb: `<div class="grid w-72 grid-cols-2 gap-4">
  <LpStat online label="Servers online" :value="tOnline" />
  <LpStat label="Revenue" :value="tRevenue" :delta="tDelta" delta-suffix="%" />
</div>`,
  thumbLoop: { every: 2000, frames: [{ tOnline: "43", tRevenue: "€8,420", tDelta: 12.4 }, { tOnline: "41", tRevenue: "€8,135", tDelta: -3.4 }, { tOnline: "46", tRevenue: "€9,010", tDelta: 7.1 }] }
} satisfies EntryDef
