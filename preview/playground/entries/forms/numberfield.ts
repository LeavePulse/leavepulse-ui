import { reactive } from "vue"
import { LpNumberField } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "NumberField",
  description:
    "Numeric input with stepper buttons, min/max/step, optional unit, and `size` (sm/md/lg) as on LpInput. The stepper buttons are named through `labels` (scope \"numberField\") instead of reka's built-in English.",
  components: { LpNumberField },
  state: () => reactive({ value: 30, watts: 10, millis: 380 }),
  template: `<div class="w-48 space-y-3">
  <LpNumberField v-model="value" :min="0" :max="100" :step="5" size="sm" aria-label="Volume" :labels="{ increase: 'Plus 5', decrease: 'Minus 5' }" />
  <LpNumberField v-model="watts" :min="0" unit="W" aria-label="Power" />
  <LpNumberField v-model="millis" :min="0" unit="mA" size="lg" aria-label="Current" />
  <p class="text-xs text-muted">value: {{ value }}</p>
</div>`,
  thumb: `<div class="flex w-44 flex-col gap-2">
  <LpNumberField :model-value="tLevel" :min="0" :max="100" :step="5" />
  <LpNumberField :model-value="tMilli" unit="mA" />
</div>`,
  thumbLoop: { every: 1500, frames: [{ tLevel: 30, tMilli: 380 }, { tLevel: 35, tMilli: 420 }, { tLevel: 40, tMilli: 450 }, { tLevel: 35, tMilli: 400 }] },
} satisfies EntryDef
