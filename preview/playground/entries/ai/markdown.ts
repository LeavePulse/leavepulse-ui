import { reactive } from "vue"
import { LpButton, LpMarkdown } from "../../../../src"
import type { EntryDef } from "../shared"

const ANSWER = `### Weekend plan

Churn **pistachio** first thing Saturday, then *vanilla* once the first batch is in the freezer.

1. Check the tubs left: \`3 pistachio\`, \`1 vanilla\`
2. Ask @mira to cover the morning shift
   - she knows the new machine
3. Note it in [the rota](https://example.com/rota)

> Keep one spare tub for the Sunday tasting.

\`\`\`ts
const batches = tubsLeft < 4 ? 2 : 1
\`\`\``

export default {
  name: "Markdown",
  description:
    "Markdown for chat text, safe to feed while it streams in: an assistant's answer drawn as it arrives, a message from history, a short help text.\n\n- Paragraphs, headings, lists (nested), quotes, fenced code, rules; bold, italic, struck, inline code, links, bare URLs and @mentions. No HTML: the text is drawn as text, and a link that is not http(s), mailto, tel or a path shows as its words only.\n- `streaming`: the end of a text still arriving is read as meant (an open fence is a code block, `**bol` is already bold, a half-written link shows its words), a caret blinks after the last word, new blocks fade in.\n- `#` is h3 by default (`headingLevel`): a message is part of a page. Code blocks are LpCodeBlock; `#code`, `#link` and `#mention` draw them your way (`mention` sets the pattern, e.g. Discord's `<@123>`).\n- `parseMarkdown(text, { streaming })` is exported for a renderer of the app's own.",
  components: { LpMarkdown, LpButton },
  state: () => {
    const s = reactive({
      text: ANSWER,
      streaming: false,
      async stream() {
        if (s.streaming) return
        s.streaming = true
        s.text = ""
        for (let i = 0; i < ANSWER.length; ) {
          i = Math.min(ANSWER.length, i + 2 + Math.floor(Math.random() * 6))
          s.text = ANSWER.slice(0, i)
          await new Promise((r) => setTimeout(r, 30))
        }
        s.streaming = false
      },
    })
    return s
  },
  template: `<div class="flex w-[34rem] max-w-full flex-col gap-3">
  <div><LpButton size="xs" variant="soft" :disabled="streaming" @click="stream()">Stream it in</LpButton></div>
  <LpMarkdown :text="text" :streaming="streaming" />
</div>`,
  thumb: `<LpMarkdown class="w-56 text-xs" text="**Churn** pistachio *first*, then:\n- check the \`tubs\`\n- ask @mira" />`,
} satisfies EntryDef
