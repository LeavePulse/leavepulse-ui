import { reactive } from "vue"
import { LpPattern, LpSegmented } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Pattern",
  description:
    "A quiet pattern behind a section: dots, a grid, diagonal lines, a cross grid. For a hero, an empty state, a login or a splash, where a shader backdrop would be too much or too heavy.\n\n- Fills its positioned parent behind the content and takes no pointer events. `size` (cell, px), `tone`, `opacity`, `fade` (`radial`, `top`, `bottom`, `none`).\n- Pure CSS: gradients and a mask, nothing animated.",
  components: { LpPattern, LpSegmented },
  state: () => reactive({ variant: "dots", variants: ["dots", "grid", "lines", "cross"].map((v) => ({ value: v, label: v })) }),
  template: `<div class="flex w-[34rem] max-w-full flex-col gap-3">
  <LpSegmented v-model="variant" :options="variants" size="sm" aria-label="Pattern" />
  <section class="relative isolate grid h-56 place-items-center overflow-hidden rounded-card border border-line">
    <LpPattern :variant="variant" />
    <div class="text-center"><p class="text-2xl font-semibold">Host your world</p><p class="text-sm text-muted">Pattern behind, content in front.</p></div>
  </section>
</div>`,
  thumb: `<div class="relative isolate h-28 w-56 overflow-hidden rounded-card border border-line"><LpPattern variant="grid" :size="14" /></div>`,
} satisfies EntryDef
