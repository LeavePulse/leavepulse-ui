import { LpButton, LpMagnetic } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Magnetic",
  description:
    "Leans what it wraps toward a nearby mouse and springs back when it leaves, so the one primary action of a screen (the launcher's Play) meets the cursor a little way. Keep it to one or two per screen. `reach` is how far past the edge the pull is felt, `strength` the fraction of the distance it travels. Layout is untouched (only `translate` moves); touch and reduced motion leave it still.",
  components: { LpMagnetic, LpButton },
  template: `<div class="flex h-48 w-96 items-center justify-center gap-8">
  <LpMagnetic><LpButton size="lg">Play</LpButton></LpMagnetic>
  <LpMagnetic :reach="40" :strength="0.4"><LpButton variant="outline">Stronger, shorter</LpButton></LpMagnetic>
</div>`,
  thumb: `<div class="flex h-24 items-center justify-center">
  <div class="transition-[translate] duration-(--duration-slow) ease-(--ease-settle)" :style="{ translate: tPull }">
    <LpButton size="lg">Play</LpButton>
  </div>
</div>`,
  thumbLoop: { every: 1100, frames: [{ tPull: "0px 0px" }, { tPull: "8px -4px" }, { tPull: "0px 0px" }, { tPull: "-7px 3px" }] },
} satisfies EntryDef
