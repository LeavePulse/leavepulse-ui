import { reactive } from "vue"
import avatarSunny from "../../../assets/avatar-sunny.png"
import { LpImageCompare } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Image compare",
  description:
    "Two pictures of the same thing split by a divider dragged across: a theme before and after, a compressed image against the original. A press anywhere moves the divider there and drags it; on touch only a sideways drag does, so the page still scrolls. `hover` follows a mouse without pressing. The divider is a slider to the keyboard (arrows 5%, Shift 20%, Home/End). A sideways touchpad swipe or Shift + wheel over the picture moves the divider; a mouse notch steps it 5% while it is focused. `v-model` is its place, 0–1. `#before`/`#after` slots take any content in place of an image. Right-click it to show all of one side or split in the middle again; the divider glides there. Follows the reading direction. The divider is soft: the grip stays under the finger while the line's ends follow on a spring, so a quick drag bows the line and the picture's edge with it, and a flick carries it on to the edge.",
  components: { LpImageCompare },
  state: () => reactive({ split: 0.5, pic: avatarSunny }),
  template: `<div class="flex flex-col gap-4">
  <LpImageCompare v-model="split" :after="pic" class="aspect-square w-80">
    <template #before><img :src="pic" alt="Before: faded" class="size-full object-cover grayscale contrast-75" draggable="false" /></template>
  </LpImageCompare>
  <LpImageCompare hover class="h-40 w-80" :labels="{ before: 'Light', after: 'Dark' }">
    <template #before><div class="grid size-full place-items-center bg-white text-[#0b1210]">Light theme</div></template>
    <template #after><div class="grid size-full place-items-center bg-[#0b1210] text-white">Dark theme</div></template>
  </LpImageCompare>
  <p class="text-xs text-muted">Divider at {{ Math.round(split * 100) }}% · the second one follows the mouse</p>
</div>`,
  thumb: `<LpImageCompare :model-value="tSplit" class="h-36 w-56">
  <template #before><div class="size-full bg-[linear-gradient(135deg,#334155,#64748b)]" /></template>
  <template #after><div class="size-full bg-[linear-gradient(135deg,#0ea5e9,#22c55e)]" /></template>
</LpImageCompare>`,
  thumbLoop: { every: 1200, frames: [{ tSplit: 0.3 }, { tSplit: 0.7 }] },
} satisfies EntryDef
