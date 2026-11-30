import { reactive } from "vue"
import { LpCard, LpRevealOnScroll, LpSegmented } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Reveal on scroll",
  description:
    "Content that arrives the first time it is scrolled into view: a block of cards, a section further down a long page.\n\n- Motion: `preset` is `fade`, `rise`, `blur` or `scale`; `direction` is the way it travels; `delay` and `duration` are in ms.\n- `stagger` animates the direct children one after another (the steps stop growing after ten, so long lists still finish quickly).\n- Plays once, through the Web Animations API on transform and opacity; reduced motion shows everything at once.\n- Components that animate their own arrival (charts, progress) do not need it: they wait for `useReveal` themselves.",
  components: { LpRevealOnScroll, LpCard, LpSegmented },
  state: () =>
    reactive({
      preset: "rise",
      presets: [
        { value: "fade", label: "Fade" },
        { value: "rise", label: "Rise" },
        { value: "blur", label: "Blur" },
        { value: "scale", label: "Scale" },
      ],
      round: 0,
    }),
  template: `<div class="flex w-96 flex-col gap-3">
  <LpSegmented v-model="preset" :options="presets" @update:model-value="round++" />
  <div class="h-72 overflow-auto rounded-card border border-line bg-surface-soft p-3">
    <div class="flex h-56 items-end justify-center pb-4 text-xs text-muted">↓ scroll down ↓</div>
    <LpRevealOnScroll :key="preset + round" :preset="preset" :stagger="80" class="flex flex-col gap-2">
      <LpCard v-for="n in 5" :key="n" variant="flat" class="text-sm">Card {{ n }}</LpCard>
    </LpRevealOnScroll>
    <div class="h-24" />
  </div>
</div>`,
  thumb: `<LpRevealOnScroll :key="tRound" :stagger="120" class="flex w-56 flex-col gap-2">
  <LpCard v-for="n in 3" :key="n" variant="flat" padded class="py-2 text-sm">Section {{ n }}</LpCard>
</LpRevealOnScroll>`,
  thumbLoop: { every: 1800, frames: [{ tRound: 0 }, { tRound: 1 }] },
} satisfies EntryDef
