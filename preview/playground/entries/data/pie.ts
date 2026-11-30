import { reactive } from "vue"
import { LpPie, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Pie / Donut",
  description:
    "Shares of a whole, as a pie or a donut.\n\n- Slices: any number; the tail folds into \"Other\" (which keeps its total and a count), so twenty categories stay readable without losing data.\n- Pointer: hover lifts a slice; click pins a selection; Ctrl toggles, Shift takes a range, dragging across gathers, right-click opens a menu.\n- Accessibility: the legend works from the keyboard, and `data-table` (on Services) adds a visually hidden table for screen readers.\n- Loading: `loading` draws a pulsing ring (a disc for `pie`) at the chart's size with legend rows beside it, and eases into the chart; the sweep waits for the data.",
  components: { LpPie, LpSwitch },
  state: () =>
    reactive({
      loading: false,
      disk: [
        { label: "Containers", value: 412 },
        { label: "Images", value: 186 },
        { label: "Volumes", value: 143 },
        { label: "Logs", value: 61 },
        { label: "Free", value: 181, color: "var(--color-surface-soft)" },
      ],
      fleet: [
        { label: "Running", value: 38, color: "var(--color-action)" },
        { label: "Stopped", value: 3, color: "var(--color-muted)" },
        { label: "Crashloop", value: 1, color: "var(--color-danger)" },
      ],
      // Twenty categories: what a shared kit actually gets handed.
      langs: [
        { label: "TypeScript", value: 4120 }, { label: "Python", value: 3880 },
        { label: "Rust", value: 2140 }, { label: "Vue", value: 1980 },
        { label: "Java", value: 940 }, { label: "Go", value: 610 },
        { label: "Shell", value: 420 }, { label: "SQL", value: 380 },
        { label: "CSS", value: 310 }, { label: "Kotlin", value: 240 },
        { label: "HTML", value: 190 }, { label: "Dockerfile", value: 160 },
        { label: "YAML", value: 140 }, { label: "TOML", value: 95 },
        { label: "Proto", value: 88 }, { label: "Makefile", value: 42 },
        { label: "JSON", value: 38 }, { label: "Lua", value: 21 },
        { label: "Nix", value: 12 }, { label: "Perl", value: 4 },
      ],
      picked: "nothing selected",
      sliceMenu: (slice: { label: string }, selection: { label: string }[]) =>
        selection.length > 1
          ? [
              { label: `Compare ${selection.length} slices`, icon: "lucide:git-compare" },
              { label: "Copy totals", icon: "lucide:copy", separatorBefore: true },
            ]
          : [
              { label: `Drill into ${slice.label}`, icon: "lucide:search" },
              { label: "Exclude", icon: "lucide:eye-off" },
              { label: "Copy value", icon: "lucide:copy", shortcut: "⌘C", separatorBefore: true },
            ],
    }),
  template: `<div class="flex w-full max-w-3xl flex-col gap-10">
  <label class="flex items-center gap-2 text-sm text-muted"><LpSwitch v-model="loading" /> Loading</label>
  <div class="-mt-6 flex flex-wrap gap-10 max-sm:justify-center">
    <LpPie
      :slices="disk"
      :loading="loading"
      title="Disk usage"
      subtitle="data-vps · 983 GB"
      unit=" GB"
      :show-percent="false"
      :menu-items="sliceMenu"
      @selection-change="picked = $event.length ? $event.map(s => s.label).join(' + ') : 'nothing selected'"
    />
    <LpPie
      :slices="fleet"
      type="pie"
      :loading="loading"
      title="Services"
      :size="150"
      :max-slices="0"
      data-table
    />
  </div>

  <p class="-mt-6 text-xs text-muted">
    Selected: {{ picked }} — click a slice, Ctrl-click to add, Shift for a range,
    drag across to gather, right-click for a menu.
  </p>

  <!-- 20 slices in, 6 drawn: the tail is summed, not dropped. -->
  <LpPie
    :slices="langs"
    title="Lines by language"
    subtitle="20 categories in — the tail folds into Other, which keeps its count"
    other-label="Other languages"
    sort-by-size
  />

  <!-- Callout mode: leader lines instead of a legend. Labels are stacked and
       pushed apart, so a cluster of slivers stays readable. -->
  <LpPie
    :slices="langs"
    type="pie"
    :labels="true"
    :size="200"
    title="Callouts"
    subtitle="Names on the leader lines — no legend to cross-reference"
    sort-by-size
  />

  <!-- The same 20, unfolded. Nothing is lost either way; this one is just
       harder to read, which is the point of the default. -->
  <LpPie
    :slices="langs"
    title="Same data, every slice drawn"
    :max-slices="0"
    :size="150"
    :show-total="false"
  />
</div>`,
  thumb: `<LpPie :slices="tFleet" :size="120" :show-total="false" />`,
  thumbLoop: {
    every: 2200,
    frames: [
      { tFleet: [{ label: "Running", value: 38, color: "var(--color-action)" }, { label: "Stopped", value: 3, color: "var(--color-muted)" }, { label: "Crashloop", value: 1, color: "var(--color-danger)" }] },
      { tFleet: [{ label: "Running", value: 30, color: "var(--color-action)" }, { label: "Stopped", value: 8, color: "var(--color-muted)" }, { label: "Crashloop", value: 4, color: "var(--color-danger)" }] },
      { tFleet: [{ label: "Running", value: 41, color: "var(--color-action)" }, { label: "Stopped", value: 1, color: "var(--color-muted)" }, { label: "Crashloop", value: 0, color: "var(--color-danger)" }] },
    ],
  }
} satisfies EntryDef
