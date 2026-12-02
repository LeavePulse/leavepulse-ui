import { reactive } from "vue"
import { LpTextarea } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Textarea",
  description:
    "Multi-line input. Optional `label`/`hint`/`error` wrap it in a form field. `attachments` lets files be pasted, dropped or picked with the paperclip and lists them as chips under the box (`v-model:files`); `accept`, `maxBytes` and `maxFiles` bound them, and a refused file arrives as `rejected`.",
  components: { LpTextarea },
  state: () => reactive({ value: "", note: "", files: [] as File[] }),
  template: `<div class="w-80">
  <LpTextarea v-model="value" label="Billing address" hint="Street, building, apt." placeholder="Multi-line…" />
  <LpTextarea v-model="value" label="Broadcast" counter maxlength="200" placeholder="Server restarts in 5 minutes…" />
  <LpTextarea v-model="note" v-model:files="files" attachments accept="image/*" label="Bug report" hint="Paste or drop screenshots." :rows="3" />
</div>`,
  thumb: `<div class="w-64">
  <LpTextarea model-value="12 Long Street, apt. 4" label="Billing address" :rows="2" />
</div>`,
} satisfies EntryDef
