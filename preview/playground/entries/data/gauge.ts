import { reactive } from "vue"
import { LpGauge, LpSlider } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Gauge",
  description:
    "One reading within a range, as a dial: CPU load, disk, a score.\n\n- Scale: steps (`thresholds`, in the gauge's own units) colour the arc and notch the track; unset, the capacity scale applies (warning from 80%, danger from 90%), the same one LpProgress and LpQuota use.\n- Motion: arc and figure move off one tweened value and sweep in when first seen.\n- Accessibility: a `role=\"meter\"` whose spoken value names the step it is in.\n- `variant=\"full\"` is a 270° dial. LpProgress's ring stays the shape for progress toward done.",
  components: { LpGauge, LpSlider },
  state: () => reactive({ load: 64, score: 72 }),
  template: `<div class="flex flex-col gap-8">
  <div class="flex w-80 flex-col gap-3">
    <LpSlider v-model="load" :min="0" :max="100" />
  </div>
  <div class="flex flex-wrap items-end gap-8">
    <LpGauge :value="load" label="CPU" unit="%" />
    <LpGauge :value="load" label="CPU" unit="%" variant="full" :size="140" />
    <!-- Higher is better: the steps rise toward ok. -->
    <LpGauge
      :value="score"
      label="Match score"
      :thresholds="[{ at: 0, tone: 'danger' }, { at: 50, tone: 'warning' }, { at: 75, tone: 'ok' }]"
      :size="140"
    />
    <LpGauge :value="load * 0.9 + 20" :min="20" :max="110" label="GPU" unit="°C" tone="brand" :show-thresholds="false" :size="120" />
  </div>
  <div class="flex w-80 flex-col gap-3">
    <span class="text-xs text-muted">Score</span>
    <LpSlider v-model="score" :min="0" :max="100" />
  </div>
</div>`,
  thumb: `<div class="flex items-end gap-5">
  <LpGauge :value="tLoad" label="CPU" unit="%" :size="128" :animate-on-mount="false" />
  <LpGauge :value="tTemp" :min="20" :max="100" label="Temp" unit="°" variant="full" :size="96" :show-thresholds="false" :animate-on-mount="false" tone="brand" />
</div>`,
  thumbLoop: {
    every: 1800,
    frames: [
      { tLoad: 42, tTemp: 55 },
      { tLoad: 84, tTemp: 71 },
      { tLoad: 96, tTemp: 88 },
      { tLoad: 23, tTemp: 47 },
    ],
  },
} satisfies EntryDef
