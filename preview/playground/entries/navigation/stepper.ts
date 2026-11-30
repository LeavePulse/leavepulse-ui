import { reactive } from "vue"
import { LpButton, LpStepper } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Stepper",
  description: "Multi-step progress indicator. `current` takes an index or a step key; pass `completed` when a flow finishes steps out of order. Moving on fills the connector and turns the number into a tick.",
  components: { LpStepper, LpButton },
  state: () =>
    reactive({
      step: 1,
      steps: [
        { key: "account", label: "Account" },
        { key: "profile", label: "Profile", icon: "lucide:user" },
        { key: "done", label: "Done" },
      ],
    }),
  template: `<div class="flex w-full flex-col gap-6">
  <LpStepper :steps="steps" :current="step" />
  <div class="flex gap-2">
    <LpButton size="sm" variant="outline" :disabled="step === 0" @click="step--">Back</LpButton>
    <LpButton size="sm" :disabled="step === steps.length" @click="step++">Next</LpButton>
  </div>
  <LpStepper :steps="steps" current="profile" :completed="['account', 'done']" />
</div>`,
  thumb: `<div class="w-72">
  <LpStepper :steps="steps" :current="tStep" />
</div>`,
  thumbLoop: { every: 1500, frames: [{ tStep: 1 }, { tStep: 2 }, { tStep: 0 }] }
} satisfies EntryDef
