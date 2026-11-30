import { LpHighlight } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Highlight",
  description:
    "A phrase marked the way a pen would, drawn as it comes into view: a highlighter `marker`, an `underline`, or a `circle` round it, in any `tone`. For the one phrase in a headline or an onboarding line that carries the point. Drawn once (`delay` ms after it shows); under reduced motion it is simply there. The text stays plain text to a screen reader.",
  components: { LpHighlight },
  template: `<div class="flex max-w-xl flex-col gap-6 text-2xl font-semibold leading-snug">
  <p class="m-0">Run your server <LpHighlight>in one click</LpHighlight>.</p>
  <p class="m-0">Backups that <LpHighlight variant="underline" tone="success">just work</LpHighlight>.</p>
  <p class="m-0">You do <LpHighlight variant="circle" tone="danger">not</LpHighlight> need SSH.</p>
</div>`,
  thumb: `<p class="text-lg font-semibold">Run it <span class="rounded bg-brand/35 px-1">in one click</span></p>`,
} satisfies EntryDef
