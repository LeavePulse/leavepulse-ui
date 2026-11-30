import { reactive } from "vue"
import { LpButton, LpCard, LpInput, LpSegmented, LpTextReveal } from "../../../../src"
import { options } from "../../support/text"
import type { EntryDef } from "../shared"

export default {
  name: "TextReveal",
  description:
    "Text that arrives word by word or letter by letter: each piece fades in, rises a little and comes into focus.\n\n- For the one line a screen is about (a hero heading, an empty state, a fresh result), not body copy.\n- Plays the first time it is on screen; `play` hands the moment to the app and a new `replay-key` plays it again.\n- A changed `text` only moves the words that changed: the gone ones fade, the new ones arrive in their place.\n- Screen readers get the whole string once; it wraps like ordinary text.",
  components: { LpTextReveal, LpSegmented, LpButton, LpInput, LpCard },
  state: () =>
    reactive({
      by: "word",
      units: options(["word", "letter"]),
      replay: 0,
      text: "Your server is ready to take players",
      status: "3 builds running",
      statuses: options(["3 builds running", "4 builds running", "All builds passed"]),
    }),
  template: `<div class="flex w-[28rem] flex-col gap-4">
  <div class="flex items-center gap-2">
    <LpSegmented v-model="by" :options="units" size="sm" />
    <LpButton size="sm" variant="outline" @click="replay++">Replay</LpButton>
  </div>
  <LpCard>
    <LpTextReveal :text="text" :by="by" :replay-key="replay" as="h2" class="m-0 text-2xl font-semibold text-ink" />
  </LpCard>
  <LpInput v-model="text" placeholder="Type a heading" />

  <!-- A changing line: only the words that change move. -->
  <div class="flex items-center gap-2">
    <LpSegmented v-model="status" :options="statuses" size="sm" />
  </div>
  <LpTextReveal :text="status" class="text-sm text-muted" />
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-2">
  <LpTextReveal :text="tHead" :replay-key="tKey" as="p" class="m-0 text-xl font-semibold leading-snug text-ink" />
  <LpTextReveal :text="tLine" by="letter" class="text-sm text-muted" />
</div>`,
  thumbLoop: {
    every: 2400,
    frames: [
      { tHead: "Your server is ready", tKey: 0, tLine: "3 builds running" },
      { tHead: "Your server is ready", tKey: 0, tLine: "4 builds running" },
      { tHead: "Your server is ready", tKey: 1, tLine: "All builds passed" },
    ],
  },
} satisfies EntryDef
