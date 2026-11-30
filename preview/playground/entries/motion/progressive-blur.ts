import { reactive } from "vue"
import { LpProgressiveBlur, LpSegmented } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Progressive blur",
  description:
    "An edge where content dissolves instead of being cut: the top of a list under a sticky header, the foot of a feed above a floating composer. Six backdrop blurs, each twice the one before and masked to its own band, make a ramp with no line where it starts.\n\n- Place it over the edge (`sticky` or `absolute`); it takes no pointer events.\n- `side`, `size` (how far in), `strength` (the blur at the very edge, px); a tint of the surface rides along (`tint=false` drops it).\n- Only backdrop-filter and a mask: nothing is measured in script.",
  components: { LpProgressiveBlur, LpSegmented },
  state: () =>
    reactive({
      strength: 12,
      strengths: [
        { value: 6, label: "Soft" },
        { value: 12, label: "Medium" },
        { value: 24, label: "Strong" },
      ],
    }),
  template: `<div class="flex flex-col items-start gap-3">
  <LpSegmented v-model="strength" :options="strengths" size="sm" aria-label="Strength" />
  <div class="relative h-72 w-80 overflow-auto rounded-card border border-line bg-surface">
    <div class="sticky top-0 z-[2] flex h-11 items-center bg-transparent px-4 text-sm font-semibold">Activity</div>
    <LpProgressiveBlur side="top" size="5rem" :strength="strength" class="sticky -mt-11" />
    <ul class="-mt-20 flex flex-col gap-2 px-4 pb-4 pt-12">
      <li v-for="n in 24" :key="n" class="flex items-center gap-3 rounded-card border border-line bg-surface-raised p-3 text-sm">
        <span class="size-6 shrink-0 rounded-full" :style="{ background: 'hsl(' + n * 37 + ' 70% 55%)' }" />
        Deploy #{{ 1200 + n }} finished
      </li>
    </ul>
    <LpProgressiveBlur side="bottom" size="5rem" :strength="strength" class="sticky" />
  </div>
</div>`,
  thumb: `<div class="relative h-28 w-56 overflow-hidden rounded-card border border-line">
  <div class="flex flex-col gap-1 p-2"><div v-for="n in 6" :key="n" class="h-3 rounded bg-surface-raised" /></div>
  <LpProgressiveBlur side="bottom" size="3.5rem" class="absolute" />
</div>`,
} satisfies EntryDef
