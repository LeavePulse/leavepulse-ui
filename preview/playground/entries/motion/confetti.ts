import { reactive } from "vue"
import { confetti, LpButton, LpSlideConfirm } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Confetti",
  description:
    "A burst of confetti for a moment worth it: the first deploy, a plan paid for, a long import done. Not for every save: a celebration that comes every time celebrates nothing.\n\n- `confetti()` from the middle, `confetti({ from: element })` from what was pressed, `confetti({ from: { x: 0.5, y: 1 }, angle: 90, spread: 50 })` as a fountain from the bottom; `count`, `velocity`, `colors`.\n- The colours are the theme's (brand, action, accent, danger), read as it fires.\n- One canvas over the page that takes no pointer events and leaves when the last piece has fallen; bursts share it.\n- Under reduced motion it does nothing and returns false: pair it with a message, never make it the message.",
  components: { LpButton, LpSlideConfirm },
  state: () =>
    reactive({
      burst: (event: MouseEvent) => confetti({ from: event.currentTarget as Element }),
      fountain: () => confetti({ from: { x: 0.5, y: 1 }, angle: 90, spread: 45, velocity: 18, count: 160 }),
      paid: () => new Promise<void>((done) => setTimeout(() => { confetti(); done() }, 700)),
    }),
  template: `<div class="flex flex-col items-start gap-4">
  <div class="flex flex-wrap gap-2">
    <LpButton @click="burst">From this button</LpButton>
    <LpButton variant="outline" @click="fountain">Fountain from the bottom</LpButton>
  </div>
  <LpSlideConfirm :action="paid" tone="success" :labels="{ slide: 'Slide to pay $120' }" />
</div>`,
  thumb: `<div class="flex items-center gap-1 text-2xl">🎉</div>`,
  thumbState: false,
} satisfies EntryDef
