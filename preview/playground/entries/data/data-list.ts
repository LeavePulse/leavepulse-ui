import { reactive } from "vue"
import { LpButton, LpDataList, LpSlider, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "DataList",
  description:
    "Label and value pairs as a real description list: side by side when the list itself is wide enough, stacked when it is not (a container query), values that change roll, copy buttons on hover, a placeholder for empty values, an `icon` before a label and a quiet second line (`sub`) under a value. `monoLabels` sets every label in monospace (config keys, env vars), an item's `monoLabel` over it.",
  components: { LpDataList, LpSlider, LpSwitch, LpButton },
  state: () => {
    const state = reactive({
      width: 420,
      online: 12,
      divided: true,
      bump: () => (state.online = Math.max(0, state.online + Math.round(Math.random() * 8 - 4))),
    })
    return state
  },
  template: `<div class="flex w-full max-w-md flex-col gap-4">
  <div class="flex flex-wrap items-center gap-3">
    <div class="flex min-w-40 flex-1 items-center gap-2 text-xs text-muted">
      <span>Width</span>
      <LpSlider v-model="width" :min="220" :max="448" aria-label="Card width" class="min-w-0 flex-1" />
      <output class="w-10 text-right tabular-nums">{{ width }}px</output>
    </div>
    <LpSwitch v-model="divided" label="Dividers" />
    <LpButton size="xs" variant="outline" @click="bump()">Players ±</LpButton>
  </div>
  <div class="max-w-full rounded-card border border-line bg-surface px-4 py-1" :style="{ width: width + 'px' }">
    <LpDataList
      :divided="divided"
      :items="[
        { label: 'Address', value: 'play.leavepulse.net:25565', mono: true, copyable: true },
        { label: 'Region', value: 'Frankfurt', sub: 'eu-central, 18 ms away', icon: 'lucide:map-pin' },
        { label: 'Players', value: online + ' / 40' },
        { label: 'Version', value: '1.21.4', mono: true, hint: 'Clients on older versions are refused.' },
        { label: 'Server id', value: 'srv_01HZX4Q8M2', mono: true, copyable: true },
        { label: 'Backup', value: null },
      ]"
    />
  </div>
</div>`,
  thumb: `<div class="w-72 rounded-card border border-line bg-surface px-3 py-0.5">
  <LpDataList
    size="sm"
    divided
    layout="horizontal"
    :items="[
      { label: 'Address', value: 'play.leavepulse.net', mono: true },
      { label: 'Region', value: 'Frankfurt' },
      { label: 'Players', value: tPlayers },
      { label: 'Backup', value: null },
    ]"
  />
</div>`,
  thumbLoop: { every: 1600, frames: [{ tPlayers: "12 / 40" }, { tPlayers: "15 / 40" }, { tPlayers: "9 / 40" }] },
} satisfies EntryDef
