import { reactive } from "vue"
import { LpSelectionActions, LpTextarea } from "../../../../src"
import type { EntryDef } from "../shared"

const later = (ms: number) => new Promise((r) => setTimeout(r, ms))

export default {
  name: "SelectionActions",
  description:
    "AI actions on selected text: select a phrase and a small pill appears under it (above it when there is no room) with what can be done to it.\n\n- Rewrite thinks for at least `think` ms (900, 300..2000), then the new words arrive word by word out of a blur in place of the selection (`stagger` ms apart).\n- Explain opens the pill into a note: the `#note` slot, or what the action's `run` returned.\n- Actions are yours (`actions`, each with a `run(text, signal)` that returns the new text); the defaults (Explain, Improve, Shorten) only emit `action`, whose `replace()` hands text back. More than `visible` hide behind a chevron.\n- With `v-model:text` the component draws the text and writes the change back; otherwise it changes the slot's text in place.\n- Alt+Enter takes focus from the selection into the pill, ← → move, Enter runs, Escape closes and gives focus and the selection back. Right-click the selection: the same actions and Copy.\n- Text fields inside it work too (LpTextarea, LpInput, any textarea or text input): the pill sits at the selected words, measured from a mirror of the field, and the new text replaces just that fragment as typing would (undoable, with an `input` event for v-model), left selected. `action` and `replace` carry `from`, `to` and the `field`.",
  components: { LpSelectionActions, LpTextarea },
  state: () =>
    reactive({
      text: "Pistachio holds the top slot all weekend. Churn it first thing Saturday so the batch has time to firm up before the afternoon rush.",
      draft: "Pistachio holds the top slot all weekend. Churn it first thing Saturday so the batch has time to firm up.",
      think: 900,
      stagger: 60,
      actions: [
        {
          id: "explain",
          label: "Explain",
          icon: "lucide:message-circle",
          note: true,
          run: async (t: string) => (await later(200), `“${t.trim()}” — in short: do it early so it is ready in time.`),
        },
        {
          id: "improve",
          label: "Improve",
          icon: "lucide:lightbulb",
          run: async () => (await later(300), "Churn it first thing on Saturday, giving the batch time to set before the afternoon crowd."),
        },
        { id: "shorten", label: "Shorten", icon: "lucide:scissors", run: async () => (await later(200), "Churn it early Saturday.") },
      ],
    }),
  template: `<div class="flex w-96 flex-col gap-3">
  <p class="text-xs text-muted">Select a few words below.</p>
  <LpSelectionActions v-model:text="text" :actions="actions" :think="think" :stagger="stagger" class="text-sm leading-6 text-ink" />
  <p class="text-xs text-muted">Or select words in a field.</p>
  <LpSelectionActions :actions="actions" :think="think">
    <LpTextarea v-model="draft" label="Task description" :rows="3" />
  </LpSelectionActions>
</div>`,
  thumb: `<div class="w-56 text-xs leading-5 text-ink"><span>Pistachio holds the top slot. </span><span class="rounded-sm bg-brand-soft">Churn it first thing Saturday.</span><div class="mx-auto mt-2 flex w-max gap-1 rounded-full border border-line bg-surface-overlay px-2 py-1 shadow-panel"><span>Explain</span><span class="text-muted">·</span><span>Improve</span></div></div>`,
} satisfies EntryDef
