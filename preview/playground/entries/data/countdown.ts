import { reactive } from "vue"
import { LpButton, LpCountdown, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Countdown",
  description:
    "Time left until a moment (`to`) or for a wait (`seconds`).\n\n- Format: a clock under an hour, the two largest units above (\"2d 3h\"), rounded up so 0:00 means now; each digit rolls on its own.\n- No drift: the time is always deadline minus now, ticks land on the second, and a hidden tab stops ticking and is right again on return.\n- A ring or bar shows what is left; `urgent-at` turns it danger; `paused` freezes it.\n- `done` fires once, and a `done` slot replaces the digits.\n- role=\"timer\", with polite announcements only at round marks.\n- Pure helpers (`splitTime`, `formatTime`, `timeParts`) are exported.",
  components: { LpCountdown, LpButton, LpSwitch },
  state: () =>
    reactive({
      paused: false,
      doneCount: 0,
      maintenance: Date.now() + 2 * 86_400_000 + 3 * 3_600_000 + 12 * 60_000,
      launch: Date.now() + 14 * 60_000 + 30_000,
      launchFrom: Date.now() - 5 * 60_000,
    }),
  template: `<div class="flex w-full max-w-xl flex-col gap-6">
  <p class="text-sm text-muted">
    We sent a code to your email. Resend in
    <LpCountdown ref="resend" :seconds="15" class="text-ink" @done="doneCount++">
      <template #done><button class="text-brand underline" @click="$refs.resend.restart()">Resend now</button></template>
    </LpCountdown>
  </p>

  <div class="flex flex-wrap items-center gap-8">
    <LpCountdown :seconds="45" progress="ring" :ring-size="72" :urgent-at="10" :paused="paused" class="text-base" />
    <div class="flex flex-col gap-1">
      <span class="text-xs text-muted">Maintenance in</span>
      <LpCountdown :to="maintenance" class="text-2xl text-ink" />
    </div>
    <div class="flex w-48 flex-col gap-1">
      <span class="text-xs text-muted">Lobby closes in</span>
      <LpCountdown :to="launch" :from="launchFrom" progress="bar" class="text-lg text-ink" />
    </div>
  </div>

  <label class="flex items-center gap-2 text-sm text-muted"><LpSwitch v-model="paused" /> Pause the ring</label>
  <span class="text-xs text-muted">done fired {{ doneCount }} time(s)</span>
</div>`,
  thumb: `<div class="flex w-64 items-center justify-center gap-6">
  <LpCountdown :seconds="tSec" progress="ring" :ring-size="72" :urgent-at="5" class="text-base" />
  <div class="flex flex-col gap-1">
    <span class="text-xs text-muted">Maintenance in</span>
    <LpCountdown :seconds="tLong" class="text-xl text-ink" />
  </div>
</div>`,
  thumbLoop: { every: 20000, frames: [{ tSec: 20, tLong: 183_720 }, { tSec: 21, tLong: 183_721 }] },
} satisfies EntryDef
