import { reactive } from "vue"
import { LpSlider } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Slider",
  description: "Single-value slider, min/max/step.",
  components: { LpSlider },
  state: () => reactive({ value: 40 }),
  template: `<div class="w-72">
  <LpSlider v-model="value" :min="0" :max="100" />
  <p class="mt-2 text-xs text-muted">value: {{ value }}</p>
</div>`,
  thumb: `<div class="w-64">
  <LpSlider :model-value="tValue" :min="0" :max="100" />
  <p class="mt-2 text-center text-xs text-muted">{{ tValue }}</p>
</div>`,
  thumbLoop: { every: 1500, frames: [{ tValue: 64 }, { tValue: 28 }, { tValue: 82 }, { tValue: 45 }] }
} satisfies EntryDef
