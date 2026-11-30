import { reactive } from "vue"
import { LpMapPicker, LpIcon } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "MapPicker",
  description:
    "The picker on its own: drag to pan, wheel or the buttons to zoom, click to drop the pin. v-model is { lat, lon }. Raster {z}/{x}/{y} tiles from any server via `tiles` — no mapping library, so nothing extra reaches the bundle.",
  components: { LpMapPicker, LpIcon },
  state: () => reactive({ point: { lat: 50.0875, lon: 14.4213 } }),
  template: `<div class="w-full max-w-xl">
  <LpMapPicker v-model="point" :zoom="14" height="18rem" />
  <p class="mt-2 text-xs text-muted">{{ point.lat.toFixed(5) }}, {{ point.lon.toFixed(5) }}</p>
</div>`,
  thumb: `<div class="relative h-32 w-64 overflow-hidden rounded-card border border-line bg-surface-soft">
  <div class="absolute inset-0 opacity-60" style="background-image: linear-gradient(var(--color-line) 1px, transparent 1px), linear-gradient(90deg, var(--color-line) 1px, transparent 1px); background-size: 32px 32px" />
  <div class="absolute left-0 right-0 top-1/2 h-2 -rotate-6 bg-surface-raised" />
  <div class="absolute bottom-0 left-1/3 top-0 w-1.5 rotate-12 bg-surface-raised" />
  <LpIcon name="lucide:map-pin" :size="28" class="absolute -translate-x-1/2 -translate-y-full text-brand transition-[left,top] duration-700 ease-out" :style="{ left: tPin[0] + '%', top: tPin[1] + '%' }" />
  <div class="absolute right-2 top-2 flex flex-col overflow-hidden rounded-control border border-line bg-surface-raised text-muted">
    <span class="grid size-6 place-items-center border-b border-line"><LpIcon name="lucide:plus" :size="13" /></span>
    <span class="grid size-6 place-items-center"><LpIcon name="lucide:minus" :size="13" /></span>
  </div>
</div>`,
  thumbLoop: { every: 2000, frames: [{ tPin: [50, 50] }, { tPin: [30, 72] }, { tPin: [68, 36] }] },
} satisfies EntryDef
