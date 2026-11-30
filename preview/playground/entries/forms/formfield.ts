import { reactive } from "vue"
import { LpButton, LpFormField, LpInput } from "../../../../src"
import { RatingControl } from "../../demos"
import type { EntryDef } from "../shared"

export default {
  name: "FormField",
  description:
    "Label, control and hint/error wrapper.\n\n- Wiring: the field hands its control the label's id, the id of the hint or error line and its invalid/required/disabled state, so kit controls need no wiring.\n- Own controls read the same context with `useField()`, as the rating below does.\n- Notes: for a passing remark rather than a validation error, `notify(text, { tone, duration })` (on the field's ref, or on `useField()` from a control inside) floats a note under the control and fades the hint out under it, so nothing below moves.\n- Outside a field: `useFieldNotice()` with `LpFieldNotice` does the same for a control outside any field.",
  components: { LpFormField, LpInput, LpButton, RatingControl },
  state: () => reactive({ value: "", rating: 0 }),
  template: `<div class="flex w-80 flex-col gap-4">
  <LpFormField label="Nickname" hint="Shown on your profile" required>
    <template #default="{ id }"><LpInput :id="id" v-model="value" placeholder="Steve" /></template>
  </LpFormField>
  <LpFormField label="Email" error="That doesn't look like an email">
    <template #default="{ id }"><LpInput :id="id" v-model="value" invalid /></template>
  </LpFormField>
  <LpFormField label="Bare kit control" hint="No slot props: the field context wires it">
    <LpInput v-model="value" />
  </LpFormField>
  <LpFormField label="Your own control" :error="rating === 0 ? 'Pick a rating' : undefined" required>
    <RatingControl v-model="rating" />
  </LpFormField>
  <LpFormField ref="slug" label="Slug" hint="Part of the page address">
    <div class="flex gap-2">
      <LpInput v-model="value" placeholder="my-page" class="min-w-0 flex-1" />
      <LpButton size="sm" variant="outline" @click="$refs.slug.notify('Copied to the clipboard')">Copy</LpButton>
      <LpButton size="sm" variant="outline" @click="$refs.slug.notify('That slug is taken', { tone: 'danger' })">Check</LpButton>
    </div>
  </LpFormField>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-3">
  <LpFormField label="Nickname" required>
    <LpInput model-value="Steve" size="sm" />
  </LpFormField>
  <LpFormField label="Email" :error="tEmail.includes('.') ? undefined : 'That doesn\\'t look like an email'" :hint="tEmail.includes('.') ? 'We never share it' : undefined">
    <LpInput :model-value="tEmail" size="sm" />
  </LpFormField>
</div>`,
  thumbLoop: { every: 1900, frames: [{ tEmail: "steve@" }, { tEmail: "steve@mail.com" }] },
} satisfies EntryDef
