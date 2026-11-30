import { reactive } from "vue"
import { LpWheelPicker } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "WheelPicker",
  description:
    "A drum of choices turned to the one wanted: an hour, a minute, a count, on a phone above all. The browser's own scrolling turns it (finger, wheel, trackpad) with row-by-row snapping; rows curve away like a drum's and fade toward the edges. `v-model` changes once the drum comes to rest. A press on a row turns to it. A listbox to the keyboard (↑ ↓, Page Up/Down, Home/End). A disabled row is passed over. `rows` in view (odd), `rowHeight`. Several side by side make a time or date picker.",
  components: { LpWheelPicker },
  state: () =>
    reactive({
      hour: 18,
      minute: 30,
      hours: Array.from({ length: 24 }, (_, i) => ({ value: i, label: String(i).padStart(2, "0") })),
      minutes: Array.from({ length: 12 }, (_, i) => ({ value: i * 5, label: String(i * 5).padStart(2, "0") })),
      size: "M",
      sizes: ["XS", "S", { value: "M" }, "L", { value: "XL", disabled: true }, "XXL"],
    }),
  template: `<div class="flex flex-wrap items-start gap-8">
  <div class="flex flex-col items-center gap-2">
    <div class="flex w-40 items-center gap-1 rounded-card border border-line bg-surface-raised p-2">
      <LpWheelPicker v-model="hour" :options="hours" label="Hour" />
      <span class="text-lg font-semibold text-muted">:</span>
      <LpWheelPicker v-model="minute" :options="minutes" label="Minute" />
    </div>
    <p class="text-xs text-muted">{{ String(hour).padStart(2, "0") }}:{{ String(minute).padStart(2, "0") }}</p>
  </div>
  <div class="flex flex-col items-center gap-2">
    <LpWheelPicker v-model="size" :options="sizes" label="Size" :rows="3" class="w-24" />
    <p class="text-xs text-muted">Size {{ size }} (XL sold out)</p>
  </div>
</div>`,
  thumb: `<div class="flex w-36 items-center gap-1">
  <LpWheelPicker v-model="hour" :options="hours" label="Hour" />
  <span class="font-semibold text-muted">:</span>
  <LpWheelPicker v-model="minute" :options="minutes" label="Minute" />
</div>`,
} satisfies EntryDef
