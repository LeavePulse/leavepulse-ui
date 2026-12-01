import { reactive } from "vue"
import { LpImageAccordion } from "../../../../src"
import type { EntryDef } from "../shared"

/* Five made-up landscapes: a sky, a far ridge and a near one, as SVG. */
function scene(sky: [string, string], far: string, near: string, sun: string) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 400' preserveAspectRatio='xMidYMid slice'><defs><linearGradient id='s' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${sky[0]}'/><stop offset='1' stop-color='${sky[1]}'/></linearGradient></defs><rect width='300' height='400' fill='url(%23s)'/><circle cx='210' cy='120' r='34' fill='${sun}' opacity='.85'/><path d='M0 260 L70 190 L130 240 L200 170 L300 250 L300 400 L0 400Z' fill='${far}'/><path d='M0 320 L90 260 L170 310 L250 270 L300 300 L300 400 L0 400Z' fill='${near}'/></svg>`
  return `data:image/svg+xml;utf8,${svg.replace(/#/g, "%23")}`
}
const worlds = [
  { src: scene(["#7cc4f2", "#d8eef9"], "#5d8a6e", "#2f5a43", "#fff6c9"), alt: "Survival, a green valley", caption: "Survival" },
  { src: scene(["#f4a36c", "#fbd6a8"], "#b5653f", "#6e3622", "#fff1d6"), alt: "Desert canyon at dusk", caption: "Canyon" },
  { src: scene(["#20264a", "#4b3b7a"], "#2c2a52", "#15142c", "#e9e6ff"), alt: "A night over the mountains", caption: "Night run" },
  { src: scene(["#bfe3f0", "#f4fbfd"], "#9fb8c8", "#e9f3f7", "#ffffff"), alt: "Snow fields", caption: "Tundra" },
  { src: scene(["#ff9bb3", "#ffd5c2"], "#c45f86", "#7d2f5a", "#fff0f4"), alt: "A pink sunset", caption: "Blossom" },
]

export default {
  name: "ImageAccordion",
  description:
    "Pictures in a row of narrow panels: the one pointed at opens wide while its neighbours give way around it, and the row keeps its width.\n\n- `open` (0–100) is how much room the pointed one takes, `reach` how far the swell carries into its neighbours, `bounce` how much it rings as it settles; `gap` is the air between panels, and the corners follow it.\n- Each panel moves on its own spring, so a sweep across the row reads as one wave.\n- A group of buttons to the keyboard: ← → walk and open the panels, Enter or Space picks (`v-model`). With nothing pointed at, the picked one stays open.\n- The open panel's caption rises in; a soft swell sound as one opens; right-click opens or copies the picture.",
  components: { LpImageAccordion },
  state: () => reactive({ worlds, picked: null as number | null }),
  template: `<div class="flex w-full max-w-xl flex-col gap-3">
  <LpImageAccordion v-model="picked" :items="worlds" class="h-72" />
  <p class="text-xs text-muted">Picked: {{ picked === null ? "none" : worlds[picked].caption }}</p>
</div>`,
  thumb: `<LpImageAccordion :items="worlds" :model-value="2" class="h-28 w-64" />`,
} satisfies EntryDef
