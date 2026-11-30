import { reactive } from "vue"
import { LpTextarea } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Textarea",
  description: "Multi-line input. Optional `label`/`hint`/`error` wrap it in a form field.",
  components: { LpTextarea },
  state: () => reactive({ value: "" }),
  template: `<div class="w-80">
  <LpTextarea v-model="value" label="Billing address" hint="Street, building, apt." placeholder="Multi-line…" />
  <LpTextarea v-model="value" label="Broadcast" counter maxlength="200" placeholder="Server restarts in 5 minutes…" />
</div>`,
  thumb: `<div class="w-64">
  <LpTextarea model-value="12 Long Street, apt. 4" label="Billing address" :rows="2" />
</div>`,
} satisfies EntryDef
