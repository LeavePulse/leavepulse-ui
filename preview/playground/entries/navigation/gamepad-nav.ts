import { reactive } from "vue"
import { LpButton, LpIcon, LpModal } from "../../../../src"
import { GamepadNav } from "../shared"
import type { EntryDef } from "../shared"

export default {
  name: "Gamepad navigation",
  description:
    "useGamepadNav: a game controller drives the page. The D-pad or left stick moves focus to the nearest control in that direction (spatialNav's nextInDirection, inside the open dialog when there is one), A presses it, B closes the open dialog or calls onBack, the bumpers call onPrevious/onNext and Start onMenu, and the right stick scrolls. While a controller is in use the root carries data-input=\"gamepad\" and focus gets a thicker ring.",
  components: { GamepadNav, LpButton, LpModal, LpIcon },
  state: () => reactive({ open: false, last: "" }),
  template: `<div class="flex flex-col items-center gap-4">
  <p class="text-sm text-muted"><GamepadNav @fired="(what) => (last = what)" /></p>
  <div class="grid grid-cols-3 gap-2">
    <LpButton v-for="n in 9" :key="n" variant="soft" @click="last = 'Button ' + n">Button {{ n }}</LpButton>
  </div>
  <LpButton variant="action" @click="open = true">Open a dialog</LpButton>
  <p class="text-sm text-muted">Last: {{ last || "nothing yet" }}</p>
  <LpModal v-model:open="open" title="A dialog" size="sm">
    <div class="flex gap-2">
      <LpButton variant="soft" @click="last = 'Dialog: first'">First</LpButton>
      <LpButton variant="soft" @click="last = 'Dialog: second'">Second</LpButton>
    </div>
  </LpModal>
</div>`,
  thumb: `<div class="flex items-center gap-4">
  <LpIcon name="lucide:gamepad-2" :size="36" class="text-muted" />
  <div class="grid grid-cols-3 gap-1.5">
    <LpButton v-for="n in 6" :key="n" size="sm" variant="soft" :class="n === tFocus ? 'ring-[3px] ring-ring ring-offset-2 ring-offset-surface' : ''">{{ n }}</LpButton>
  </div>
</div>`,
  thumbLoop: { every: 1400, frames: [{ tFocus: 5 }, { tFocus: 6 }, { tFocus: 3 }, { tFocus: 2 }] },
} satisfies EntryDef
