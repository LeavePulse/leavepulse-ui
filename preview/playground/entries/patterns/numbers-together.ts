import { reactive } from "vue"
import { LpFormField, LpNumberField, LpRangeSlider, LpSlider } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Numbers and ranges",
  description: "A number field and a slider can edit the same value: type an exact amount or drag to explore. A range slider selects two bounds instead. Clearing the number field keeps its empty state; the slider keeps a numeric fallback.",
  related: [
    { id: "numberfield", description: "An exact number, units, bounds and keyboard stepping. A blank field is null." },
    { id: "slider", description: "One bounded value, adjusted continuously by pointer or keyboard." },
    { id: "range-slider", description: "Two endpoints of an interval, with an optional minimum gap." },
    { id: "formfield", description: "The shared label, description and validation around either control." },
  ],
  components: { LpFormField, LpNumberField, LpSlider, LpRangeSlider },
  state: () => reactive({ capacity: 64 as number | null, range: [20, 80] as [number, number] }),
  template: `<div class="flex w-full max-w-md flex-col gap-6">
  <LpFormField label="Capacity" description="Type an exact percentage or use the slider below.">
    <LpNumberField v-model="capacity" :min="0" :max="100" unit="%" />
  </LpFormField>
  <LpSlider :model-value="capacity ?? 0" @update:model-value="capacity = $event" :min="0" :max="100" aria-label="Capacity slider" />
  <LpFormField label="Alert window" :description="range[0] + '% to ' + range[1] + '%'">
    <LpRangeSlider v-model="range" :min="0" :max="100" :aria-labels="['Lower bound', 'Upper bound']" />
  </LpFormField>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-4"><LpNumberField :model-value="64" unit="%" aria-label="Capacity" /><LpSlider :model-value="64" aria-label="Capacity slider" /></div>`,
} satisfies EntryDef
