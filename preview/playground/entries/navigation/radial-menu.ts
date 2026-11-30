import { reactive } from "vue"
import { LpRadialMenu, LpSegmented } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Radial menu",
  description:
    "A handful of actions in a ring around the button that opened them: a canvas's quick tools, a board's add button, emotes. Every choice is the same short distance away, so the hand learns the direction.\n\n- Click the trigger, then a choice. Or press and hold, move toward a choice and let go on it: one gesture, like a marking menu.\n- `start` places the first choice (−90 is the top), `sweep` shares out the circle (360 a ring, 180 a fan), `radius` sizes it.\n- A menu to the keyboard: Enter opens it with the first choice focused, the arrows go round, Escape and a click outside close it.",
  components: { LpRadialMenu, LpSegmented },
  state: () => {
    const s = reactive({
      picked: "—",
      shape: "ring",
      shapes: [
        { value: "ring", label: "Ring" },
        { value: "fan", label: "Fan" },
      ],
      items: [
        { id: "note", label: "Note", icon: "lucide:sticky-note" },
        { id: "image", label: "Image", icon: "lucide:image" },
        { id: "link", label: "Link", icon: "lucide:link" },
        { id: "task", label: "Task", icon: "lucide:square-check" },
        { id: "table", label: "Table", icon: "lucide:table" },
        { id: "code", label: "Code", icon: "lucide:code" },
      ],
      onSelect: (item: { label: string }) => { s.picked = item.label },
    })
    return s
  },
  template: `<div class="flex flex-col items-center gap-6">
  <LpSegmented v-model="shape" :options="shapes" size="sm" aria-label="Shape" />
  <div class="grid h-64 w-80 place-items-center" :class="shape === 'fan' ? 'items-end pb-6' : ''">
    <LpRadialMenu :items="items" label="Add to the board" :start="shape === 'fan' ? -180 : -90" :sweep="shape === 'fan' ? 180 : 360" :radius="shape === 'fan' ? 96 : 80" @select="onSelect" />
  </div>
  <p class="text-sm text-muted">Picked: <span class="font-medium text-ink">{{ picked }}</span></p>
</div>`,
  thumbState: false,
  thumb: `<div class="relative grid size-44 place-items-center">
  <div class="absolute inset-2 rounded-full border border-line bg-surface-raised/70" />
  <span v-for="n in 6" :key="n" class="absolute grid size-8 place-items-center rounded-full border border-line bg-surface-raised shadow-md" :class="n === 2 ? 'scale-110 bg-brand border-brand' : ''" :style="{ transform: 'translate(' + Math.cos((n - 1) * Math.PI / 3 - Math.PI / 2) * 58 + 'px,' + Math.sin((n - 1) * Math.PI / 3 - Math.PI / 2) * 58 + 'px)' }"><span class="size-3 rounded-sm" :class="n === 2 ? 'bg-ink-inverse' : 'bg-ink/30'" /></span>
  <span class="relative grid size-10 rotate-45 place-items-center rounded-full bg-brand text-lg font-semibold text-ink-inverse shadow-panel">+</span>
</div>`,
} satisfies EntryDef
