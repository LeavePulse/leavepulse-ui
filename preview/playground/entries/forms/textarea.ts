import { reactive } from "vue"
import { LpTextarea } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Textarea",
  description:
    "Multi-line input. Optional `label`/`hint`/`error` wrap it in a form field. `attachments` lets files be pasted, dropped or picked with the paperclip and lists them as chips under the box (`v-model:files`), or inside its frame above the text with `attachmentsPlace=\"inside\"`; `accept`, `maxBytes` and `maxFiles` bound them, and a refused file arrives as `rejected`. Switching `attachmentsPlace` folds the chips out of one place and into the other. For pictures that sit in the text itself, between the words, see RichEditor's \"Message with pictures\" (`variant=\"field\"` with `attachmentsPlugin`).",
  components: { LpTextarea },
  state: () => reactive({ value: "", note: "", files: [] as File[], message: "", pictures: [] as File[] }),
  template: `<div class="w-80">
  <LpTextarea v-model="value" label="Billing address" hint="Street, building, apt." placeholder="Multi-line…" />
  <LpTextarea v-model="value" label="Broadcast" counter maxlength="200" placeholder="Server restarts in 5 minutes…" />
  <LpTextarea v-model="note" v-model:files="files" attachments accept="image/*" label="Bug report" hint="Paste or drop screenshots." :rows="3" />
  <LpTextarea v-model="message" v-model:files="pictures" attachments attachments-place="inside" accept="image/*" label="Message" hint="The pictures sit in the field, above the text." autosize :rows="2" />
</div>`,
  thumb: `<div class="w-64">
  <LpTextarea model-value="12 Long Street, apt. 4" label="Billing address" :rows="2" />
</div>`,
} satisfies EntryDef
