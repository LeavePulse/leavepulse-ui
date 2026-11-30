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
  thumb: `<div class="relative flex h-36 w-60 items-end justify-center pb-3">
  <span class="absolute" style="left:45%;top:21%;width:9px;height:3px;rotate:31deg;background:var(--color-brand);opacity:0.55" /><span class="absolute" style="left:10%;top:11%;width:8px;height:4px;rotate:67deg;background:var(--color-action);opacity:0.65" /><span class="absolute" style="left:50%;top:9%;width:8px;height:4px;rotate:59deg;background:var(--color-accent);opacity:0.75" /><span class="absolute" style="left:8%;top:13%;width:6px;height:6px;border-radius:9999px;rotate:41deg;background:var(--color-danger);opacity:0.85" /><span class="absolute" style="left:12%;top:32%;width:9px;height:3px;rotate:-47deg;background:var(--color-brand);opacity:0.95" /><span class="absolute" style="left:58%;top:9%;width:8px;height:4px;rotate:-39deg;background:var(--color-action);opacity:0.55" /><span class="absolute" style="left:84%;top:9%;width:8px;height:4px;rotate:31deg;background:var(--color-accent);opacity:0.65" /><span class="absolute" style="left:32%;top:7%;width:6px;height:6px;border-radius:9999px;rotate:-36deg;background:var(--color-danger);opacity:0.75" /><span class="absolute" style="left:57%;top:20%;width:8px;height:4px;rotate:68deg;background:var(--color-brand);opacity:0.85" /><span class="absolute" style="left:77%;top:41%;width:8px;height:4px;rotate:-24deg;background:var(--color-action);opacity:0.95" /><span class="absolute" style="left:78%;top:26%;width:8px;height:4px;rotate:25deg;background:var(--color-accent);opacity:0.55" /><span class="absolute" style="left:74%;top:10%;width:9px;height:3px;rotate:-55deg;background:var(--color-danger);opacity:0.65" /><span class="absolute" style="left:30%;top:65%;width:6px;height:6px;border-radius:9999px;rotate:66deg;background:var(--color-brand);opacity:0.75" /><span class="absolute" style="left:44%;top:61%;width:6px;height:6px;border-radius:9999px;rotate:46deg;background:var(--color-action);opacity:0.85" /><span class="absolute" style="left:42%;top:33%;width:9px;height:3px;rotate:-24deg;background:var(--color-accent);opacity:0.95" /><span class="absolute" style="left:35%;top:12%;width:9px;height:3px;rotate:6deg;background:var(--color-danger);opacity:0.55" /><span class="absolute" style="left:67%;top:45%;width:6px;height:6px;border-radius:9999px;rotate:44deg;background:var(--color-brand);opacity:0.65" /><span class="absolute" style="left:81%;top:11%;width:9px;height:3px;rotate:-40deg;background:var(--color-action);opacity:0.75" /><span class="absolute" style="left:57%;top:23%;width:8px;height:4px;rotate:17deg;background:var(--color-accent);opacity:0.85" /><span class="absolute" style="left:66%;top:55%;width:9px;height:3px;rotate:-60deg;background:var(--color-danger);opacity:0.95" /><span class="absolute" style="left:13%;top:42%;width:9px;height:3px;rotate:17deg;background:var(--color-brand);opacity:0.55" /><span class="absolute" style="left:48%;top:65%;width:8px;height:4px;rotate:46deg;background:var(--color-action);opacity:0.65" />
  <span class="relative rounded-control bg-brand px-4 py-2 text-sm font-medium text-ink-inverse shadow-panel">Deployed</span>
</div>`,
  thumbState: false,
} satisfies EntryDef
