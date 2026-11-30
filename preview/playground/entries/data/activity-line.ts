import { reactive } from "vue"
import { LpActivityLine, LpButton, LpCard, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Activity Line",
  description:
    "A hairline over the edge of a card, table or page saying \"something is happening here\": a sweep while the length of the work is unknown, a fill once `value` is known, and on `active` going false a run to the end and a fade. It waits `delay` ms before appearing, so a fast load never flashes it, and lies over the edge of its positioned parent without moving anything (`placement=\"inline\"` takes a line in the flow instead).",
  components: { LpActivityLine, LpButton, LpCard, LpSwitch },
  state: () => reactive({ active: true, determinate: false, value: 30 }),
  template: `<div class="flex w-96 flex-col gap-4">
  <div class="flex flex-wrap items-center gap-4 text-sm text-muted">
    <label class="flex items-center gap-2"><LpSwitch v-model="active" /> Active</label>
    <label class="flex items-center gap-2"><LpSwitch v-model="determinate" /> Known progress</label>
    <LpButton size="sm" variant="soft" @click="value = Math.min(100, value + 20)">+20%</LpButton>
    <LpButton size="sm" variant="soft" @click="value = 0">Reset</LpButton>
  </div>
  <LpCard class="relative overflow-hidden">
    <LpActivityLine :active="active" :value="determinate ? value : null" />
    <div class="flex flex-col gap-1 text-sm">
      <span class="text-ink">Match history</span>
      <span class="text-muted">The line sits on the card's top edge and takes no room.</span>
    </div>
  </LpCard>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-3">
  <LpCard class="relative overflow-hidden">
    <LpActivityLine :active="tActive" :value="tValue" :delay="0" />
    <div class="flex flex-col gap-2">
      <div class="h-2 w-24 rounded-pill bg-surface-soft" />
      <div class="h-2 w-40 rounded-pill bg-surface-soft" />
      <div class="h-2 w-32 rounded-pill bg-surface-soft" />
    </div>
  </LpCard>
</div>`,
  thumbLoop: {
    every: 1400,
    frames: [
      { tActive: true, tValue: null },
      { tActive: true, tValue: null },
      { tActive: true, tValue: 40 },
      { tActive: true, tValue: 80 },
      { tActive: false, tValue: 80 },
    ],
  },
} satisfies EntryDef
