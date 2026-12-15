import { reactive } from "vue"
import { LpButton, LpChatMessage, LpCopyButton, LpThinkingTrace } from "../../../../src"
import type { EntryDef } from "../shared"

const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64"><rect width="96" height="64" fill="#00b894"/></svg>')}`
const ANSWER = "The weekend is covered. Churn **pistachio** first on Saturday; @mira takes the morning shift.\n\n- 3 tubs of pistachio left\n- 1 tub of vanilla"

export default {
  name: "ChatMessage",
  description:
    "One turn of a chat: the person's own on one side, the assistant's or someone else's on the other, with who wrote it, when, the files sent with it, and room for actions, status and the assistant's reasoning.\n\n- `side=\"mine\"` sits at the end in a brand-tinted bubble; `assistant` reads full width as page text beside its mark; `other` is a bubble with the person's avatar and name.\n- The text is Markdown (LpMarkdown, `streaming` passed on) unless `plain`; the default slot draws the body yourself. `files` show as LpFileChips.\n- `continued` drops the avatar and name for the same author's next turn. `#trace` sits above the body (LpThinkingTrace), `#status` under it, `#actions` in a row under the turn: on hover and focus, always on touch, folding open once a streamed turn is finished.\n- The time is the clock in the app's zone and hour cycle (`lpConfig({ time })`), the full date on hover. `failed` takes the danger tone.",
  components: { LpChatMessage, LpThinkingTrace, LpCopyButton, LpButton },
  state: () => {
    const s = reactive({
      answer: ANSWER,
      streaming: false,
      steps: ["Reading the rota", "Counting the tubs"],
      files: [{ name: "freezer.svg", type: "image/svg+xml", size: 1_204, url: PICTURE }],
      async replay() {
        if (s.streaming) return
        s.streaming = true
        s.answer = ""
        for (let i = 0; i < ANSWER.length; ) {
          i = Math.min(ANSWER.length, i + 3 + Math.floor(Math.random() * 5))
          s.answer = ANSWER.slice(0, i)
          await new Promise((r) => setTimeout(r, 35))
        }
        s.streaming = false
      },
    })
    return s
  },
  template: `<div class="flex w-[36rem] max-w-full flex-col gap-4">
  <LpChatMessage side="mine" text="Who covers Saturday, and what do we churn first?" :files="files" :time="Date.now() - 120000" />
  <LpChatMessage side="assistant" :author="{ name: 'Helper', icon: 'lucide:sparkles' }" :text="answer" :streaming="streaming" :time="Date.now() - 60000">
    <template #trace><LpThinkingTrace :steps="steps" done :seconds="streaming ? undefined : null" /></template>
    <template #actions><LpCopyButton :value="answer" size="xs" /></template>
  </LpChatMessage>
  <LpChatMessage side="other" :author="{ name: 'Mira' }" text="I can take the morning." :time="Date.now()" />
  <LpChatMessage side="other" :author="{ name: 'Mira' }" text="Back by noon." continued />
  <div><LpButton size="xs" variant="soft" :disabled="streaming" @click="replay()">Stream the answer again</LpButton></div>
</div>`,
  thumb: `<div class="flex w-60 flex-col gap-2 text-xs"><LpChatMessage side="mine" text="Who covers Saturday?" plain /><LpChatMessage side="assistant" :author="{ name: 'Helper', icon: 'lucide:sparkles' }" text="**Mira** takes the morning." /></div>`,
} satisfies EntryDef
