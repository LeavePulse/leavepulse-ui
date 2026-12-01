import { reactive } from "vue"
import { LpSlider } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Slider",
  description:
    "Single-value slider, min/max/step. Arrows, Page keys, Home and End move it.\n\n- `variant`: `rail` (a thumb on a track), `field` (the whole row is the knob; the thumb line fades while it would run under the name or the reading) or `wake` (a thumbless row of 36 bars: the bars swept over rise with the speed of the sweep, up to 2.6x, and sink back together, so the wave is tallest at the hand).\n- `valuePill`: the value rises out of the knob while hovered, focused or dragged and trails it on a softer spring, leaning into the move; `lag` 0..100 sets how far behind.\n- `rubber`: drag past either end and the track stretches with diminishing returns, then springs back with a small overshoot.\n- Wheel: while focused a mouse notch steps it (rolling down is more); a sideways touchpad swipe or Shift + wheel moves it on hover too. A wheel it cannot use scrolls the page.",
  components: { LpSlider },
  state: () => reactive({ value: 40, pill: 60, wake: 30, bend: 0.6, lag: 50, rubber: true }),
  template: `<div class="flex w-72 flex-col gap-8 pt-6">
  <div>
    <LpSlider v-model="value" :min="0" :max="100" />
    <p class="mt-2 text-xs text-muted">value: {{ value }}</p>
  </div>
  <LpSlider v-model="pill" value-pill :lag="lag" :rubber="rubber" aria-label="With a value pill" />
  <LpSlider v-model="wake" variant="wake" value-pill :lag="lag" :rubber="rubber" aria-label="Wake" />
  <LpSlider v-model="bend" variant="field" label="Bend" :min="0" :max="1" :step="0.01" :rubber="rubber" />
</div>`,
  thumb: `<div class="w-64">
  <LpSlider :model-value="tValue" :min="0" :max="100" />
  <p class="mt-2 text-center text-xs text-muted">{{ tValue }}</p>
</div>`,
  thumbLoop: { every: 1500, frames: [{ tValue: 64 }, { tValue: 28 }, { tValue: 82 }, { tValue: 45 }] }
} satisfies EntryDef
