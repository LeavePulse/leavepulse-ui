import { reactive } from "vue"
import { LpAgentStatus, LpChatComposer, LpSelect } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "ChatComposer",
  description:
    "Where a message to an assistant (or a person) is written.\n\n- The box grows with the text (`maxRows`, then it scrolls). Enter sends, Shift+Enter breaks the line; `submit=\"mod-enter\"` swaps them. A key pressed mid-composition (an IME) never sends.\n- `send({ text, files })` fires with the trimmed text and the files, then the box empties. Nothing sends while empty, `busy` or `disabled`; while `busy` the send button is a stop button (`stop`).\n- Files: the clip, a paste or a drop onto the box (it shows where they land); chips with a thumbnail for images, the size and a remove button. `v-model:files`, `accept`, `maxFiles`.\n- `maxLength` counts down near the end. `#toolbar` sits by the clip (a model picker), `#footer` under the box.",
  components: { LpChatComposer, LpAgentStatus, LpSelect },
  state: () => {
    const s = reactive({
      draft: "",
      busy: false,
      model: "fable",
      models: [
        { value: "fable", label: "Fable" },
        { value: "fast", label: "Fast" },
      ],
      log: [] as { text: string; files: number }[],
      timer: 0 as number,
      send(d: { text: string; files: File[] }) {
        s.log.push({ text: d.text, files: d.files.length })
        s.busy = true
        s.timer = window.setTimeout(() => (s.busy = false), 2500)
      },
      stop() {
        window.clearTimeout(s.timer)
        s.busy = false
      },
    })
    return s
  },
  template: `<div class="flex w-[34rem] max-w-full flex-col gap-3">
  <ul class="flex flex-col gap-2">
    <li v-for="(m, i) in log" :key="i" class="self-end rounded-card bg-brand/15 px-3 py-2 text-sm whitespace-pre-wrap">
      {{ m.text || "(files)" }}<span v-if="m.files" class="ms-2 text-xs text-muted">+{{ m.files }} file(s)</span>
    </li>
  </ul>
  <LpAgentStatus v-if="busy" state="writing" />
  <LpChatComposer v-model="draft" :busy="busy" :max-length="2000" @send="send" @stop="stop">
    <template #toolbar>
      <LpSelect v-model="model" :options="models" size="sm" class="w-28" aria-label="Model" />
    </template>
    <template #footer>
      <p class="px-1 text-xs text-muted">Answers can be wrong. Check what matters.</p>
    </template>
  </LpChatComposer>
</div>`,
  thumb: `<LpChatComposer model-value="Summarise the last deploy" class="w-72" :attachments="false" />`,
} satisfies EntryDef
