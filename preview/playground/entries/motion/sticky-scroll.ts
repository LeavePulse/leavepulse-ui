import { LpStickyScroll } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Sticky scroll",
  description:
    "A product tour told by scrolling: steps of text go by on one side while the picture beside them stays put and changes to the step crossing the middle of the screen. `#media` draws a step's picture, `#step` its text (title and description by default); `change` reports the step. On a phone each picture sits above its step instead; `phone=\"pinned\"` keeps one picture at the top there, changing with the step, and the steps close together under it.",
  components: { LpStickyScroll },
  state: () => ({
    steps: [
      { id: "create", title: "Create a server", description: "Pick a game, a version and a region. It is up in a minute." },
      { id: "mods", title: "Add mods", description: "Search the catalogue, click Install, restart when it suits you." },
      { id: "invite", title: "Invite your friends", description: "Share the address, or let them join from the launcher." },
    ],
    hue: { create: 200, mods: 150, invite: 30 } as Record<string, number>,
  }),
  template: `<div class="h-[28rem] w-[44rem] max-w-full overflow-y-auto rounded-card border border-line px-6">
  <LpStickyScroll :steps="steps">
    <template #media="{ step }"><div class="grid h-60 place-items-center text-lg font-semibold text-white" :style="{ background: 'linear-gradient(135deg, hsl(' + hue[step.id] + ' 70% 45%), hsl(' + (hue[step.id] + 40) + ' 70% 35%))' }">{{ step.title }}</div></template>
  </LpStickyScroll>
</div>`,
  thumbState: false,
  thumb: `<div class="flex w-56 gap-2"><div class="flex flex-1 flex-col gap-2 text-[10px]"><p class="font-semibold">1 Create</p><p class="text-muted">2 Add mods</p><p class="text-muted">3 Invite</p></div><div class="h-16 flex-1 rounded-control bg-gradient-to-br from-brand to-action" /></div>`,
} satisfies EntryDef
