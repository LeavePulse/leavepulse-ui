import { reactive } from "vue"
import { LpButton, LpStepper } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Stepper",
  description: "Multi-step progress indicator. `current` takes an index or a step key; pass `completed` when a flow finishes steps out of order. Moving on fills the connector and turns the number into a tick.\n\n- `navigable` with `v-model:current` turns finished steps into buttons that go back to them (click, Enter or Space); `navigable=\"all\"` makes every step but the current one a button.\n- `labels` are the words a screen reader hears after a step's name: `completed` and `current` (scope `stepper` in the locale packs).",
  components: { LpStepper, LpButton },
  state: () =>
    reactive({
      step: 1,
      wizard: 2,
      wizardSteps: [
        { key: "plan", label: "Plan" },
        { key: "region", label: "Region" },
        { key: "software", label: "Software" },
        { key: "review", label: "Review" },
      ],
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
  <!-- Finished steps are buttons back to themselves. -->
  <LpStepper v-model:current="wizard" :steps="wizardSteps" navigable />
  <div class="flex gap-2">
    <LpButton size="sm" :disabled="wizard === wizardSteps.length - 1" @click="wizard++">Next</LpButton>
  </div>
</div>`,
  thumb: `<div class="w-72">
  <LpStepper :steps="steps" :current="tStep" />
</div>`,
  thumbLoop: { every: 1500, frames: [{ tStep: 1 }, { tStep: 2 }, { tStep: 0 }] }
} satisfies EntryDef
