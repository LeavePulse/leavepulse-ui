import { reactive } from "vue"
import { LpTimeField } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "TimeField",
  description: "Time of day as hour and minute segments (reka TimeField): type or step with the arrow keys or the wheel over the focused segment (rolling down is later; `invertWheelChange` flips it, `disableWheelChange` turns it off). Model is \"HH:mm\", like a native time input, but the clock is fixed by `hourCycle` (24 by default) instead of the browser locale, and it is themed like the other fields. Full width by default; a class like `w-32` wins over it.",
  components: { LpTimeField },
  state: () => reactive({ at: "18:30", twelve: "" }),
  template: `<div class="flex w-56 flex-col gap-3">
  <LpTimeField v-model="at" />
  <LpTimeField v-model="at" class="w-32" size="sm" />
  <LpTimeField v-model="twelve" :hour-cycle="12" locale="en-US" />
  <p class="text-xs text-muted">value: {{ at || "—" }} · {{ twelve || "—" }}</p>
</div>`,
  thumb: `<div class="flex w-40 flex-col gap-2">
  <LpTimeField :model-value="tAt" />
  <LpTimeField :model-value="tMorning" :hour-cycle="12" locale="en-US" />
</div>`,
  thumbLoop: { every: 1700, frames: [{ tAt: "18:30", tMorning: "09:15" }, { tAt: "18:45", tMorning: "09:30" }, { tAt: "19:00", tMorning: "10:00" }] },
} satisfies EntryDef
