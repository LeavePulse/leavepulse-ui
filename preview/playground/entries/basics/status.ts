import { reactive } from "vue"
import { LpSegmented, LpStatus } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Status",
  description:
    "What state something is in, as a light and a word: online, offline, degraded, down, maintenance, starting, applying, unknown, no data.\n\n- The caller passes the state; tone, pulse and wording follow, so every status in an app agrees.\n- `starting` and `down` pulse (in phase across the page), steady ones stay still; arriving at `online` gives three pulses, then the light rests. A change crossfades the light and rolls the word.\n- `variant=\"pill\"` for a header chip, `hide-label` for a dense column (the word stays for screen readers and on hover), `announce` for the one status the user is waiting on.",
  components: { LpStatus, LpSegmented },
  state: () => reactive({ state: "starting" }),
  template: `<div class="flex flex-col gap-6">
  <LpSegmented
    v-model="state"
    size="sm"
    :options="['online', 'starting', 'degraded', 'down', 'maintenance', 'offline', 'applying', 'unknown', 'no-data'].map((value) => ({ value, label: value }))"
  />
  <div class="flex flex-wrap items-center gap-6">
    <LpStatus :state="state" announce />
    <LpStatus :state="state" variant="pill" />
    <LpStatus :state="state" variant="pill" size="sm" />
    <LpStatus :state="state" hide-label />
  </div>

  <!-- A list of services: the light carries the state, the word confirms it. -->
  <ul class="flex w-72 flex-col divide-y divide-line text-sm">
    <li class="flex items-center justify-between py-2"><span class="text-ink">api-gateway</span><LpStatus state="online" /></li>
    <li class="flex items-center justify-between py-2"><span class="text-ink">matchmaker</span><LpStatus state="degraded" /></li>
    <li class="flex items-center justify-between py-2"><span class="text-ink">replays</span><LpStatus state="maintenance" /></li>
    <li class="flex items-center justify-between py-2"><span class="text-ink">eu-west-2</span><LpStatus state="down" /></li>
    <li class="flex items-center justify-between py-2"><span class="text-ink">beta-shard</span><LpStatus state="offline" label="Paused" /></li>
  </ul>
</div>`,
  thumb: `<div class="flex flex-col items-start gap-3">
  <LpStatus :state="tState" variant="pill" />
  <LpStatus state="online" />
  <LpStatus state="degraded" />
  <LpStatus state="down" />
</div>`,
  thumbLoop: {
    every: 1600,
    frames: [{ tState: "starting" }, { tState: "online" }, { tState: "degraded" }, { tState: "maintenance" }],
  },
} satisfies EntryDef
