import { reactive } from "vue"
import { LpQuota, LpSlider } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Quota",
  description:
    "\"Used of limit\": a label, a reading in its unit, a bar, and what is left.\n\n- Units: `unit=\"bytes\"` scales in binary steps through Intl's own unit names, a string is a suffix, a function says it its own way.\n- The tone rises toward the limit; past it the bar stretches to hold what is used and the limit becomes a mark along it, so 12 of 10 GB reads as running over a line instead of as a full bar.\n- `parts` stack the bar with a legend.\n- No limit reads \"No limit\" and drops the bar.",
  components: { LpQuota, LpSlider },
  state: () => reactive({ used: 6.2 }),
  template: `<div class="flex w-96 flex-col gap-8">
  <LpSlider v-model="used" :min="0" :max="14" :step="0.1" />
  <LpQuota label="Storage" :used="used * 1024 ** 3" :limit="10 * 1024 ** 3" unit="bytes" />
  <LpQuota
    label="Storage by kind"
    :limit="10 * 1024 ** 3"
    :used="used * 1024 ** 3"
    unit="bytes"
    :parts="[
      { label: 'Replays', value: used * 0.55 * 1024 ** 3 },
      { label: 'Backups', value: used * 0.3 * 1024 ** 3 },
      { label: 'Logs', value: used * 0.15 * 1024 ** 3 },
    ]"
  />
  <LpQuota label="Seats" :used="Math.round(used)" :limit="12" unit="seats" />
  <LpQuota label="Webhooks" :used="Math.round(used * 3)" unit="hooks" />
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-4">
  <LpQuota label="Storage" :used="tUsed * 1024 ** 3" :limit="10 * 1024 ** 3" unit="bytes" :animate-on-mount="false" />
  <LpQuota label="Seats" :used="tSeats" :limit="12" unit="seats" :animate-on-mount="false" />
</div>`,
  thumbLoop: {
    every: 1900,
    frames: [
      { tUsed: 4.2, tSeats: 5 },
      { tUsed: 8.6, tSeats: 10 },
      { tUsed: 12.4, tSeats: 12 },
      { tUsed: 6.1, tSeats: 7 },
    ],
  },
} satisfies EntryDef
