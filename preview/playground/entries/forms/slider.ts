import { reactive } from "vue"
import { LpSlider } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Slider",
  description:
    "Single-value slider, min/max/step. Arrows, Page keys, Home and End move it.\n\n- `variant`: `rail` (a thumb on a track), `field` (the whole row is the knob; the thumb line fades while it would run under the name or the reading) or `wake` (a thumbless row of 36 bars: the bars swept over rise with the speed of the sweep, up to 2.6x, and sink back together, so the wave is tallest at the hand).\n- `variant=\"seek\"`: a place in something long, a track or a recording. The place under the pointer is told over the line, `buffered` and `marks` show what has loaded and where the parts begin, a jump springs over, and `commitOnRelease` gives the value once, at the release.\n- `orientation=\"vertical\"` stands the rail up, more at the top.\n- `valuePill`: the value rises out of the knob while hovered, focused or dragged and trails it on a softer spring, leaning into the move; `lag` 0..100 sets how far behind.\n- `rubber`: drag past either end and the track stretches with diminishing returns, then springs back with a small overshoot.\n- `ui` reshapes any part: the last row is the `field` variant turned into a fat pill (`root`, `fill`, `label`, `reading`, `thumb`).\n- Wheel: while focused a mouse notch steps it (rolling down is more); a sideways touchpad swipe or Shift + wheel moves it on hover too. A wheel it cannot use scrolls the page.",
  components: { LpSlider },
  state: () => reactive({ value: 40, pill: 60, wake: 30, bend: 0.6, volume: 64, place: 74, level: 60, lag: 50, rubber: true, parts: [{ value: 0, label: "Intro" }, { value: 60, label: "Verse" }, { value: 150, label: "Outro" }], clock: (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` }),
  template: `<div class="flex w-72 flex-col gap-8 pt-6">
  <div>
    <LpSlider v-model="value" :min="0" :max="100" aria-label="Value" />
    <p class="mt-2 text-xs text-muted">value: {{ value }}</p>
  </div>
  <LpSlider v-model="pill" value-pill :lag="lag" :rubber="rubber" aria-label="With a value pill" />
  <LpSlider v-model="wake" variant="wake" value-pill :lag="lag" :rubber="rubber" aria-label="Wake" />
  <LpSlider v-model="bend" variant="field" label="Bend" :min="0" :max="1" :step="0.01" :rubber="rubber" />
  <LpSlider v-model="place" variant="seek" :max="200" :step="5" :page-step="30" :buffered="140" :marks="parts" :format="clock" aria-label="Place in a recording" />
  <LpSlider v-model="level" orientation="vertical" aria-label="Level" />
  <!-- The field row reshaped through \`ui\` alone: a fat pill, the fill in the brand tone, the words bold inside. -->
  <LpSlider
    v-model="volume"
    variant="field"
    label="Volume"
    :format="(v) => v + '%'"
    :rubber="rubber"
    :ui="{ root: 'h-12 rounded-pill bg-brand/10 text-base', fill: 'bg-brand/30 group-hover/knob:bg-brand/35 group-data-[dragging]/knob:bg-brand/40', label: 'ms-5 font-semibold text-ink', reading: 'me-5 font-semibold text-brand', thumb: 'hidden' }"
  />
</div>`,
  thumb: `<div class="w-64">
  <LpSlider :model-value="tValue" :min="0" :max="100" />
  <p class="mt-2 text-center text-xs text-muted">{{ tValue }}</p>
</div>`,
  thumbLoop: { every: 1500, frames: [{ tValue: 64 }, { tValue: 28 }, { tValue: 82 }, { tValue: 45 }] }
} satisfies EntryDef
