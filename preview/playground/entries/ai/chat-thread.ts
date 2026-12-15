import { reactive } from "vue"
import { LpButton, LpChatMessage, LpChatThread } from "../../../../src"
import type { EntryDef } from "../shared"

type Turn = { id: number; side: "mine" | "assistant"; text: string; streaming?: boolean }

const LINES = [
  "Check the freezer before opening.",
  "Pistachio first, it takes longest to set.",
  "Vanilla can wait until the afternoon.",
  "Keep a spare tub for the tasting.",
]

export default {
  name: "ChatThread",
  description:
    "A chat's turns in a column that keeps the newest in view; give it a height and put LpChatMessage turns in it.\n\n- It sticks to the bottom and follows an answer as it streams in. Scrolling up lets go, so reading back is never pulled down; reaching the bottom again sticks once more.\n- Let go, a \"Jump to latest\" button rises over the bottom edge (End does the same).\n- `loadOlder` is called near the top while `hasOlder`; the turns it adds above keep what is on screen in place.\n- The list is a polite `log` region. `scrollToBottom()` and `stuck` are exposed, `stuck` is also an event.",
  components: { LpChatThread, LpChatMessage, LpButton },
  state: () => {
    let next = 0
    const turn = (side: Turn["side"], text: string): Turn => ({ id: next++, side, text })
    const s = reactive({
      turns: Array.from({ length: 8 }, (_, i) => turn(i % 2 ? "assistant" : "mine", LINES[i % LINES.length]!)) as Turn[],
      hasOlder: true,
      busy: false,
      async loadOlder() {
        await new Promise((r) => setTimeout(r, 600))
        s.turns = [...Array.from({ length: 4 }, (_, i) => turn(i % 2 ? "assistant" : "mine", `Earlier: ${LINES[i]}`)), ...s.turns]
        if (s.turns.length > 20) s.hasOlder = false
      },
      async ask() {
        if (s.busy) return
        s.busy = true
        s.turns.push(turn("mine", "And what about Sunday?"))
        const answer = turn("assistant", "")
        answer.streaming = true
        s.turns.push(answer)
        const live = s.turns[s.turns.length - 1]!
        const full = "Sunday is quieter. " + LINES.join(" ") + " " + LINES.join(" ")
        for (let i = 0; i < full.length; i += 4) {
          live.text = full.slice(0, i + 4)
          await new Promise((r) => setTimeout(r, 30))
        }
        live.streaming = false
        s.busy = false
      },
    })
    return s
  },
  template: `<div class="flex w-[34rem] max-w-full flex-col gap-3">
  <LpChatThread class="h-80 rounded-card border border-line" :has-older="hasOlder" :load-older="loadOlder">
    <LpChatMessage v-for="t in turns" :key="t.id" :side="t.side" :text="t.text" :streaming="t.streaming" :author="t.side === 'assistant' ? { name: 'Helper', icon: 'lucide:sparkles' } : undefined" />
  </LpChatThread>
  <div><LpButton size="xs" variant="soft" :disabled="busy" @click="ask()">Ask (streams an answer)</LpButton></div>
</div>`,
  thumb: `<div class="flex h-28 w-60 flex-col justify-end gap-2 overflow-hidden rounded-card border border-line p-2 text-xs"><LpChatMessage side="mine" text="Sunday?" plain /><LpChatMessage side="assistant" text="Quieter. **Pistachio** first." /></div>`,
  thumbState: false,
} satisfies EntryDef
