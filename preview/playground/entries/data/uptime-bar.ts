import { reactive } from "vue"
import { LpSwitch, LpUptimeBar } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Uptime Bar",
  description: "Status-page uptime scale.\n\n- Real time: give each slice its `durations` (ms in each state) and one bad minute costs a minute, not a whole slice; without them slices weigh by their `start` to `end` span.\n- The figure is never rounded up to 100% over an outage; `uptime` takes an exact figure from the server instead.\n- Hover: a slice shows its span, the time it spent in each state and its `events`.\n- Loading: `loading` pulses a row of ticks at the bar's height and holds the figure, so the captions around it stay put.",
  components: { LpUptimeBar, LpSwitch },
  state: () =>
    reactive({
      loading: false,
      days: Array.from({ length: 60 }, (_, i) => {
        const DAY = 86_400_000
        const MIN = 60_000
        const start = Date.UTC(2026, 7, 27) + i * DAY
        const trouble: Record<number, { status: "down" | "degraded" | "maintenance"; minutes: number; at: number; text: string }> = {
          12: { status: "down", minutes: 47, at: 14 * 60 + 5, text: "Database failover, 47 min down" },
          33: { status: "degraded", minutes: 180, at: 9 * 60, text: "Slow responses from the EU region" },
          34: { status: "degraded", minutes: 12, at: 7 * 60 + 40, text: "Latency spike" },
          50: { status: "maintenance", minutes: 20, at: 3 * 60, text: "Planned upgrade" },
        }
        const t = trouble[i]
        if (!t) return { status: "operational", start, end: start + DAY, durations: { operational: DAY } }
        return {
          status: t.status,
          start,
          end: start + DAY,
          durations: { operational: DAY - t.minutes * MIN, [t.status]: t.minutes * MIN },
          events: [{ at: start + t.at * MIN, text: t.text, status: t.status }],
        }
      }),
    }),
  template: `<div class="w-96 flex flex-col gap-6">
  <label class="flex items-center gap-2 text-sm text-muted"><LpSwitch v-model="loading" /> Loading</label>
  <LpUptimeBar
    :segments="loading ? [] : days"
    :loading="loading"
    :skeleton-slices="60"
    title="api.leavepulse.io"
    start-label="60 days ago"
    end-label="Today"
  />
  <!-- custom per-status colours -->
  <LpUptimeBar
    :segments="days"
    title="custom colours"
    :colors="{ operational: '#22c55e', degraded: '#eab308', down: '#ef4444', maintenance: '#6366f1' }"
    start-label="60 days ago"
    end-label="Today"
  />
</div>`,
  thumb: `<div class="w-72">
  <LpUptimeBar :segments="[...days.slice(tShift), ...days.slice(0, tShift)]" title="api.leavepulse.io" start-label="60 days ago" end-label="Today" />
</div>`,
  thumbLoop: { every: 1600, frames: [{ tShift: 0 }, { tShift: 1 }, { tShift: 2 }, { tShift: 3 }] },
} satisfies EntryDef
