import { reactive } from "vue"
import { LpIcon, LpLiquidGlass } from "../../../../src"
import type { EntryDef } from "../shared"
import { scene } from "../../support/scenes"

const shots = [
  scene(["#7cc4f2", "#d8eef9"], "#5d8a6e", "#2f5a43", "#fff6c9"),
  scene(["#f4a36c", "#fbd6a8"], "#b5653f", "#6e3622", "#fff1d6"),
  scene(["#20264a", "#4b3b7a"], "#2c2a52", "#15142c", "#e9e6ff"),
  scene(["#ff9bb3", "#ffd5c2"], "#c45f86", "#7d2f5a", "#fff0f4"),
]

export default {
  name: "Liquid glass",
  description:
    "A pane of liquid glass: the page behind is not just blurred but bent. Toward the rim the glass curves and gathers in what lies just outside, the colours part a little at the edge, and a thin light runs along the rim.\n\n- `bend` (0–1) is how strongly the rim refracts, `fringe` (0–0.4) how far the colours part, `frost` an optional blur for text over busy content; the refraction follows the element's own corner radius.\n- Scroll the pictures under the bar to see the edge bend them.\n- Chromium draws the true refraction; Firefox and Safari get the kit's frosted glass with the same rim light.\n- Decoration only: what is inside is yours and stays crisp.",
  components: { LpLiquidGlass, LpIcon },
  state: () => reactive({ shots }),
  stage: "context",
  template: `<div class="relative h-80 w-full max-w-md overflow-hidden rounded-card">
  <div class="h-full overflow-y-auto">
    <img v-for="(src, i) in shots" :key="i" :src="src" alt="" class="block h-56 w-full object-cover" />
  </div>
  <LpLiquidGlass class="absolute inset-x-6 bottom-5 flex h-14 items-center justify-around rounded-full text-white">
    <LpIcon name="lucide:house" :size="20" />
    <LpIcon name="lucide:search" :size="20" />
    <LpIcon name="lucide:heart" :size="20" />
    <LpIcon name="lucide:user" :size="20" />
  </LpLiquidGlass>
</div>`,
  thumb: `<div class="relative h-28 w-56 overflow-hidden rounded-card">
  <img :src="shots[1]" alt="" class="size-full object-cover" />
  <LpLiquidGlass class="absolute inset-x-5 top-9 grid h-10 place-items-center rounded-full text-sm font-medium text-white">Canyon</LpLiquidGlass>
</div>`,
} satisfies EntryDef
