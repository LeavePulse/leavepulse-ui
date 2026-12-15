import { reactive } from "vue"
import { LpButton, LpProgress, LpSlider } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Progress",
  description:
    "One value as a bar, a ring or a monospace ascii bar — same data, same tones. `variant=\"ring\"` for KPI dials, where a percentage should read at a glance; `variant=\"ascii\"` for terminal-styled pages, filling in eighths of a cell so it still moves smoothly. A `class` lands on the outside of either and is merged, so `h-2.5` thickens a bare bar and `w-40` narrows a titled one.\n\n- Several values in one bar: `segments` (each `value`, `tone`, `label`, `current`) fill in order out of `max`, stacked (disk use by kind) or, with `gapped`, as a track of steps (a quiz: right, wrong, the question now, the ones to come with `tone: \"track\"`). Labelled parts get a legend and a tooltip, and a screen reader hears them as the bar's value text.",
  components: { LpProgress, LpSlider, LpButton },
  state: () => reactive({ live: 35 }),
  template: `<div class="flex flex-col gap-8">
  <!-- Driven, because a static gauge cannot show the thing a gauge is for:
       what it does when the number CHANGES. -->
  <div class="flex w-80 flex-col gap-3">
    <LpSlider v-model="live" :min="0" :max="100" />
    <div class="flex gap-2">
      <LpButton size="sm" variant="soft" @click="live = 12">12</LpButton>
      <LpButton size="sm" variant="soft" @click="live = 64">64</LpButton>
      <LpButton size="sm" variant="soft" @click="live = 97">97</LpButton>
    </div>
    <LpProgress :value="live" tone="auto" title="Live" caption />
    <LpProgress :value="live" variant="ring" tone="auto" class="self-start" />
    <LpProgress :value="live" variant="ascii" tone="auto" title="Build" caption />
  </div>

  <div class="flex w-80 flex-col gap-3">
    <LpProgress :value="35" />
    <LpProgress :value="55" class="h-2.5" />
    <LpProgress :value="70" tone="action" />
    <LpProgress :value="90" tone="danger" />
  </div>

  <!-- A usage row: title + reading, and tone="auto" colouring itself by how
       full it is. This is what a capacity gauge needs, so it lives here rather
       than being rebuilt (with raw colours) in each consumer. -->
  <div class="flex w-80 flex-col gap-3">
    <LpProgress title="CPU" :value="34" tone="auto" caption />
    <LpProgress title="Memory" :value="82" tone="auto" caption="52 GB / 64 GB" />
    <LpProgress title="Disk" :value="94" tone="auto" caption="924 GB / 983 GB" />
  </div>

  <div class="flex w-96 flex-col gap-6">
    <LpProgress
      title="Disk"
      caption="41 GB / 64 GB"
      :max="64"
      :segments="[{ value: 18, tone: 'brand', label: 'Worlds' }, { value: 15, tone: 'warning', label: 'Backups' }, { value: 8, tone: 'neutral', label: 'Logs' }]"
    />
    <LpProgress
      gapped
      title="Quiz"
      caption
      :max="6"
      :legend="false"
      :segments="[{ value: 1, tone: 'success' }, { value: 1, tone: 'success' }, { value: 1, tone: 'danger' }, { value: 1, tone: 'brand', current: true }, { value: 1, tone: 'track' }, { value: 1, tone: 'track' }]"
    />
  </div>

  <div class="flex flex-wrap items-center gap-6">
    <LpProgress variant="ring" :value="85" label />
    <LpProgress variant="ring" :value="92" tone="action" label />
    <LpProgress variant="ring" :value="68" tone="accent" label />
    <LpProgress variant="ring" :value="97" tone="danger" label />
    <LpProgress variant="ring" :value="100" tone="action" label />
    <LpProgress variant="ring" :value="42" :size="64" :thickness="6" label="3/8" />
    <LpProgress variant="ring" :value="60" :size="20" :thickness="3" />
  </div>
</div>`,
  thumb: `<div class="flex w-64 items-center gap-5">
  <div class="flex min-w-0 flex-1 flex-col gap-3">
    <LpProgress title="CPU" :value="tCpu" tone="auto" caption :animate-on-mount="false" />
    <LpProgress title="Disk" :value="tDisk" tone="auto" caption :animate-on-mount="false" />
  </div>
  <LpProgress variant="ring" :value="tCpu" :size="56" label :animate-on-mount="false" />
</div>`,
  thumbLoop: { every: 1800, frames: [{ tCpu: 64, tDisk: 94 }, { tCpu: 31, tDisk: 72 }, { tCpu: 88, tDisk: 51 }] }
} satisfies EntryDef
