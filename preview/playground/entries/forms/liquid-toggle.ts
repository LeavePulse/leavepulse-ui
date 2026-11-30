import { reactive } from "vue"
import { LpLiquidToggle } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Liquid toggle",
  description:
    "A switch with some give: the thumb stretches as it runs across, wobbles as it lands, and the colour pours in from the side it left. For the one switch a page is about (go live, a feature flag on its own card); LpSwitch is the everyday one.\n\n- A button with role `switch`: Space and Enter flip it. `label` or the default slot names it; without one pass `aria-label`.\n- The stretch animates the thumb's scale only, so it never fights the travel. Under reduced motion the thumb just moves.",
  components: { LpLiquidToggle },
  state: () => reactive({ live: false, beta: true }),
  template: `<div class="flex flex-col gap-4">
  <LpLiquidToggle v-model="live" label="Go live" />
  <LpLiquidToggle v-model="beta" label="Beta features" />
  <LpLiquidToggle disabled label="Locked by your plan" />
</div>`,
  thumbState: false,
  thumb: `<div class="flex flex-col gap-3">
  <span class="relative block h-8 w-14 overflow-hidden rounded-full bg-brand"><span class="absolute right-1 top-1 size-6 rounded-full bg-white shadow" /></span>
  <span class="relative block h-8 w-14 overflow-hidden rounded-full border border-line bg-surface-soft"><span class="absolute left-3 top-[3px] h-6 w-9 rounded-full bg-white shadow" /></span>
</div>`,
} satisfies EntryDef
