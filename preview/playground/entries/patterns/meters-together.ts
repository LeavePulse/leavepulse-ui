import { reactive } from "vue"
import { LpGauge, LpProgress, LpQuota, LpSlider } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Progress, readings and quotas",
  description: "Similar shapes can carry different meanings. Progress answers how far a task has advanced; a gauge shows a current reading; a quota compares consumption with a limit, including overruns. The sliders change upload progress and storage consumption independently.",
  related: [
    { id: "progress", description: "A fraction toward completion, drawn as a bar or a ring. Choose a fixed tone for task progress." },
    { id: "gauge", description: "A current reading within a scale, with thresholds in the reading's own units." },
    { id: "quota", description: "Used capacity versus a limit, with units, remaining capacity and over-limit states." },
    { id: "stat", description: "A standalone figure and its trend when no bounded scale is needed." },
  ],
  components: { LpProgress, LpGauge, LpQuota, LpSlider },
  state: () => reactive({ completed: 64, usage: 72 }),
  template: `<div class="flex w-full max-w-lg flex-col gap-6">
  <LpProgress :value="completed" title="Upload progress" tone="brand" label />
  <LpSlider v-model="completed" :min="0" :max="100" aria-label="Upload progress" />
  <div class="flex flex-wrap items-center gap-6">
    <LpGauge :value="72" label="CPU" unit="%" />
    <LpQuota :used="usage" :limit="100" label="Storage" unit="GB" class="min-w-0 flex-1 basis-48" />
  </div>
  <LpSlider v-model="usage" :min="0" :max="120" aria-label="Storage usage" />
</div>`,
  thumb: `<div class="flex w-64 items-center gap-4"><LpGauge :value="72" label="CPU" unit="%" :size="96" /><LpQuota :used="72" :limit="100" label="Storage" unit="GB" class="min-w-0 flex-1" /></div>`,
} satisfies EntryDef
