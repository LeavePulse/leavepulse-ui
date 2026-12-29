import { reactive } from "vue"
import { LpTextarea, type MentionSuggestion } from "../../../../src"

const PEOPLE: MentionSuggestion[] = ["Mira Lane", "Max Rowe", "Lex Hart", "Oren Vale", "Sana Iqbal"].map((name, i) => ({ id: String(i + 1), label: name.split(" ")[0]!.toLowerCase(), description: name }))
const CHANNELS = ["general", "rules", "news", "events", "support"]
const mentions = [
  { char: "@", search: async (q: string) => (await new Promise((r) => setTimeout(r, 120)), PEOPLE.filter((p) => p.label.startsWith(q.toLowerCase()))) },
  { char: "#", search: (q: string) => CHANNELS.filter((c) => c.startsWith(q.toLowerCase())).map((c) => ({ id: c, label: c, icon: "lucide:hash" })) },
]
import type { EntryDef } from "../shared"

export default {
  name: "Textarea",
  description:
    "Multi-line input. Optional `label`/`hint`/`error` wrap it in a form field. `attachments` lets files be pasted, dropped or picked with the paperclip and lists them as chips under the box (`v-model:files`), or inside its frame above the text with `attachmentsPlace=\"inside\"`; `accept`, `maxBytes` and `maxFiles` bound them: a refused file drops into the field as a chip with the reason, shakes and falls out (read out too) and arrives as `rejected`; full, the paperclip says the limit; a `maxFiles` lowered under the files attached marks the extra ones over the limit. With `counter` the count sits in the frame beside the paperclip. Switching `attachmentsPlace` folds the chips out of one place and into the other. With `attachmentsPlace=\"inline\"` the pictures sit in the text itself, at the caret, like a word: the box becomes a small editor field, loaded on first use (a plain textarea stands in meanwhile); `v-model` stays a string with \"[name]\" for each picture and `v-model:files` holds them in text order.\n\n- Mentions: `mentions` takes trigger characters with a `search` each (may be async). Typing `@` or `#` opens the matches under the caret; ↑ ↓ walk them, Enter or Tab put one in (as `insert` writes it, `<@id>` for Discord), Escape closes it. While it is open those keys are the list's, so a composer's Enter does not send. LpInput takes the same.",
  related: [
    {
      id: "rich-editor",
      description:
        "The same field with formatting, mentions or a JSON document: `variant=\"field\"` with `attachmentsPlugin` is what `attachmentsPlace=\"inline\"` is built on.",
    },
  ],
  components: { LpTextarea },
  state: () => reactive({ mentions, chat: "", value: "", note: "", files: [] as File[], message: "", pictures: [] as File[], steps: "", stepShots: [] as File[] }),
  template: `<div class="flex w-80 flex-col gap-6">
  <LpTextarea v-model="value" label="Billing address" hint="Street, building, apt." placeholder="Multi-line…" />
  <LpTextarea v-model="value" label="Broadcast" counter maxlength="200" placeholder="Server restarts in 5 minutes…" />
  <LpTextarea v-model="note" v-model:files="files" attachments accept="image/*" :max-files="3" counter maxlength="500" label="Bug report" hint="Paste or drop up to three screenshots." :rows="3" />
  <LpTextarea v-model="message" v-model:files="pictures" attachments attachments-place="inside" accept="image/*" label="Message" hint="The pictures sit in the field, above the text." autosize :rows="2" />
  <LpTextarea v-model="steps" v-model:files="stepShots" attachments attachments-place="inline" accept="image/*" :max-files="5" counter maxlength="1000" label="Bug report, pictures in the text" hint="Paste a screenshot where it belongs: after the step it shows." placeholder="1. Open settings…" autosize :rows="3" />
  <LpTextarea v-model="chat" :mentions="mentions" label="Message with mentions" hint="Type @ for a person or # for a channel." autosize :rows="2" />
  <p class="break-words font-mono text-xs text-muted">{{ JSON.stringify(steps) }} · {{ stepShots.map((f) => f.name).join(", ") || "no files" }}</p>
</div>`,
  thumb: `<div class="w-64">
  <LpTextarea model-value="12 Long Street, apt. 4" label="Billing address" :rows="2" />
</div>`,
} satisfies EntryDef
