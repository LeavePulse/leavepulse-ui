import { reactive } from "vue"
import { LpRangeSlider, formatClipTime } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "RangeSlider",
  description:
    "Two thumbs on one track for a range rather than a value: a price from-to, a stretch of a clip, a span of years. The thumbs cannot cross, minGap keeps them apart, and format puts a label over a thumb while it is hovered, focused or dragged. The wheel moves the focused thumb or the one nearest the pointer: a notch steps it while focused, a sideways swipe or Shift + wheel slides it on hover; at an end the page scrolls.",
  components: { LpRangeSlider },
  state: () => reactive({ price: [20, 80] as [number, number], clip: [2, 9] as [number, number], formatClipTime }),
  template: `<div class="flex w-80 flex-col gap-6 pt-6">
  <div>
    <LpRangeSlider v-model="price" :min="0" :max="100" :aria-labels="['Lowest price', 'Highest price']" :format="(v) => '$' + v" />
    <p class="mt-2 text-xs text-muted">price: {{ price[0] }} to {{ price[1] }}</p>
  </div>
  <div>
    <LpRangeSlider v-model="clip" :min="0" :max="12" :step="0.1" :min-gap="0.5" :format="(v) => formatClipTime(v, true)" />
    <p class="mt-2 text-xs text-muted">loop: {{ formatClipTime(clip[0], true) }} to {{ formatClipTime(clip[1], true) }}</p>
  </div>
</div>`,
  thumb: `<div class="w-64">
  <LpRangeSlider :model-value="tPrice" :min="0" :max="100" />
  <p class="mt-2 text-center text-xs text-muted">\${{ tPrice[0] }} to \${{ tPrice[1] }}</p>
</div>`,
  thumbLoop: { every: 1600, frames: [{ tPrice: [20, 80] }, { tPrice: [35, 70] }, { tPrice: [10, 55] }, { tPrice: [45, 90] }] },
} satisfies EntryDef
