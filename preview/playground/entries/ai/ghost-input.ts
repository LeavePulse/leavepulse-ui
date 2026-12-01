import { reactive } from "vue"
import { LpGhostInput } from "../../../../src"
import type { EntryDef } from "../shared"

const COMMANDS = [
  "deploy web to production",
  "deploy web to staging",
  "deploy worker to production",
  "rollback web to the last release",
  "restart the queue workers",
  "scale web to 4 instances",
  "show logs for web from the last hour",
]

export default {
  name: "GhostInput",
  description:
    "A field that offers the rest of the line greyed after the caret: a search that knows the common queries, a command, a prompt.\n\n- `suggest(text, signal)` returns the rest (or the whole line), at once or from a server; it is asked `debounce` ms (500, 150..1500) after typing stops, and an answer for text that has since changed is dropped.\n- The suggestion streams in word by word, `stream` ms apart (45, 0..150; 0 shows it whole).\n- Tab takes it all, → at the end (or Ctrl+→ / ⌥→) the next word, and pressing any grey word takes it up to there; Escape dismisses it until the text changes. Typing the suggestion's own next letters keeps it.\n- Shown only with the caret at the end. A screen reader hears it once with how to take it.\n- `label`, `hint`, `size`, `icon` are LpInput's.",
  components: { LpGhostInput },
  state: () =>
    reactive({
      command: "",
      taken: 0,
      debounce: 500,
      stream: 45,
      suggest: async (text: string) => {
        // Pretend to ask a server.
        await new Promise((r) => setTimeout(r, 120))
        return COMMANDS.find((c) => c.startsWith(text.toLowerCase()) && c !== text.toLowerCase()) ?? ""
      },
    }),
  template: `<div class="flex w-96 flex-col gap-2">
  <LpGhostInput v-model="command" :suggest="suggest" :debounce="debounce" :stream="stream" label="Command" icon="lucide:terminal" hint="Try “de”, “ro” or “sh”. Tab takes it all, → a word, a click on a grey word up to it." @accept="taken++" />
  <p class="text-xs text-muted">Suggestions taken: {{ taken }}</p>
</div>`,
  thumb: `<LpGhostInput model-value="deploy web" :suggest="() => ' to production'" class="w-64" />`,
} satisfies EntryDef
