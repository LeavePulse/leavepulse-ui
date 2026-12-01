import { reactive } from "vue"
import { LpColorPicker } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "ColorPicker",
  description:
    "Colour field with a popover: a saturation/brightness area over a hue rail, an optional alpha rail, a hex/CSS text field and preset swatches.\n\n- Model: v-model is a CSS colour STRING; `format` picks hex/rgb/hsl on the way out, and all three are parsed on the way in.\n- Events: @change fires on release (commit versus preview).\n- Keyboard: the area and rails are arrow-key operable.\n- Wheel: a sideways swipe (or Shift + wheel) moves saturation, hue or opacity under the pointer; while the area or a rail has focus a mouse notch steps it as an arrow does (rolling down darkens) and an up/down swipe moves it. Otherwise, and at an end, the page scrolls.\n- Menu: right-click the field or the panel to copy as hex/rgb/hsl, switch which format it shows via `Show as`, or paste a colour in. Pasting takes hex, rgb() and hsl() in any CSS form, plus loose shapes like `255 0 0` or `rgb 17 34 51`.\n- `recent` remembers what you settle on and offers it back above the presets.\n- Texts: every string it renders (menu items, the Recent heading, the accessible names on the area and rails, the copy toast) goes through `labels` and the app-wide config (scope \"colorPicker\"); an explicit `copy-toast` still wins, and `false` copies silently.",
  components: { LpColorPicker },
  state: () => reactive({ brand: "#3b82f6", tint: "rgba(236, 72, 153, 0.6)" }),
  template: `<div class="flex flex-col gap-4">
  <div class="w-56">
    <LpColorPicker v-model="brand" recent />
    <p class="mt-2 text-xs text-muted">value: {{ brand }} — right-click to copy</p>
  </div>
  <div class="w-56">
    <LpColorPicker v-model="tint" alpha format="rgb" />
    <p class="mt-2 text-xs text-muted">with alpha: {{ tint }}</p>
  </div>
  <div class="flex items-center gap-3">
    <span class="size-10 rounded-card border border-line" :style="{ backgroundColor: brand }" />
    <span class="size-10 rounded-card border border-line" :style="{ backgroundColor: tint }" />
    <span class="text-xs text-muted">live preview</span>
  </div>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-3">
  <LpColorPicker :model-value="tColor" />
  <div class="flex gap-2">
    <span v-for="c in ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#a855f7', '#ec4899']" :key="c" class="size-6 rounded-control border border-line" :style="{ backgroundColor: c }" />
  </div>
</div>`,
  thumbLoop: { every: 1800, frames: [{ tColor: "#3b82f6" }, { tColor: "#22c55e" }, { tColor: "#a855f7" }, { tColor: "#f59e0b" }] },
} satisfies EntryDef
