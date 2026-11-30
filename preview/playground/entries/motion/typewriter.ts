import { reactive } from "vue"
import { LpInput, LpSwitch, LpTypewriter } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Typewriter",
  description:
    "Text typed a character at a time, optionally cycling strings: type, hold, erase, next.\n\n- For a line that suggests rather than states (what a search can find, a hero line, a terminal-style empty state), never for text the reader has to wait for.\n- Keystrokes are uneven and pause after punctuation; erasing stops at what the next string shares.\n- The box reserves the longest string's size so the line around it holds still (`reserve` off to flow in a sentence).\n- Screen readers hear each whole string once it is typed, never characters.\n- Starts on sight, pauses off screen; under reduced motion whole strings swap.",
  components: { LpTypewriter, LpSwitch, LpInput },
  state: () => reactive({ loop: true, log: "", items: ["servers", "logs", "people", "invoices"] }),
  template: `<div class="flex w-[28rem] flex-col gap-4">
  <p class="m-0 text-2xl font-semibold text-ink">
    Search <LpTypewriter :text="items" :loop="loop" class="text-brand" @typed="(i, s) => (log = s)" />
  </p>
  <p class="m-0 font-mono text-sm text-muted">
    <span class="text-action">$</span> <LpTypewriter text="docker compose up -d --wait" :start-delay="600" />
  </p>
  <label class="flex items-center gap-2 text-sm"><LpSwitch v-model="loop" /> Loop</label>
  <p class="m-0 text-xs text-muted">Last typed: {{ log || '…' }}</p>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-3">
  <p class="m-0 text-xl font-semibold text-ink">Search <LpTypewriter :text="['servers', 'logs', 'people']" loop :hold="1200" class="text-brand" /></p>
  <p class="m-0 font-mono text-xs text-muted"><span class="text-action">$</span> <LpTypewriter text="make deploy" loop :hold="1600" /></p>
</div>`,
} satisfies EntryDef
