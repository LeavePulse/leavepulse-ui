import { reactive } from "vue"
import { LpTextarea } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Textarea",
  description:
    "Multi-line input. Optional `label`/`hint`/`error` wrap it in a form field. `attachments` lets files be pasted, dropped or picked with the paperclip and lists them as chips under the box (`v-model:files`), or inside its frame above the text with `attachmentsPlace=\"inside\"`; `accept`, `maxBytes` and `maxFiles` bound them: a refused file drops into the field as a chip with the reason, shakes and falls out (read out too) and arrives as `rejected`; full, the paperclip says the limit; a `maxFiles` lowered under the files attached marks the extra ones over the limit. With `counter` the count sits in the frame beside the paperclip. Switching `attachmentsPlace` folds the chips out of one place and into the other. For pictures that sit in the text itself, between the words, see RichEditor's \"Message with pictures\" (`variant=\"field\"` with `attachmentsPlugin`).",
  related: [
    {
      id: "rich-editor",
      description:
        "Pictures in the text itself, between the words (a plain textarea cannot hold them): `variant=\"field\"` with `attachmentsPlugin`, its \"Message with pictures\" example.",
    },
  ],
  components: { LpTextarea },
  state: () => reactive({ value: "", note: "", files: [] as File[], message: "", pictures: [] as File[] }),
  template: `<div class="w-80">
  <LpTextarea v-model="value" label="Billing address" hint="Street, building, apt." placeholder="Multi-line…" />
  <LpTextarea v-model="value" label="Broadcast" counter maxlength="200" placeholder="Server restarts in 5 minutes…" />
  <LpTextarea v-model="note" v-model:files="files" attachments accept="image/*" :max-files="3" counter maxlength="500" label="Bug report" hint="Paste or drop up to three screenshots." :rows="3" />
  <LpTextarea v-model="message" v-model:files="pictures" attachments attachments-place="inside" accept="image/*" label="Message" hint="The pictures sit in the field, above the text." autosize :rows="2" />
</div>`,
  thumb: `<div class="w-64">
  <LpTextarea model-value="12 Long Street, apt. 4" label="Billing address" :rows="2" />
</div>`,
} satisfies EntryDef
