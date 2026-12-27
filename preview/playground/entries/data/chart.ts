import { reactive } from "vue"
import { LpButton, LpChart, LpSegmented, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Chart",
  description:
    "Line, area and bar charts off one data shape.\n\n- Hover snaps a crosshair to the nearest point and reads every series at once; the legend toggles series.\n- Annotations: `thresholds` draws reference lines or bands (`to`); `markers` pins events to an x position; `annotations` notes one reading. Without a `color` their words take the muted ink, not the hairline's colour.\n- On paper (print, a PDF) every chart is whole, one nobody has scrolled to included.\n- Accessibility: the plot is keyboard reachable (arrows, Home, End, Enter), reads out a generated summary, and `data-table` adds a visually hidden table of the values.\n- Range selector (`range-selector`): drag the window under the plot or its edges; a sideways swipe over it pans the window pixel for pixel and a notch on a focused edge moves that edge a point. Ctrl + wheel on the plot zooms; a plain wheel stays the page's.\n- Loading: `loading` keeps the plot's height and pulses a stand-in of the chart's type (bars, or a line; tick stubs on the axes), then swaps to the marks. An empty chart shows LpEmptyState.\n\nSoft bars: `bar-style=\"soft\"` draws wider bars rounded at both ends with no grid and no y axis (the value is in the tooltip); `future` hatches the slots still to come, a slot with no value as a full-height hatched column. A `thresholds` line marks the target, a `bands` stretch an x range, and a point written `{ y, color }` paints that one bar (the hours under the goal). Hovering eases the other bars back and lifts the hovered one; an empty future slot answers with nothing.\n\nA series can draw itself another way than the chart: `type: \"bar\" | \"line\" | \"area\"` per series makes a combo (players as bars, TPS as a line on the right axis).\n\nBars answer as columns: hover one (or Tab in and use the arrows) and it gets a ring round its whole stack while the rest mix toward the surface, and one card glides beside it on a spring. Switch Day / Week on the stacked chart: every segment moves its height and offset column by column, each a beat after its left neighbour; the bars grow up out of the baseline the same way when first seen.",
  components: { LpChart, LpButton, LpSegmented, LpSwitch },
  state: () =>
    reactive({
      loading: false,
      hours: Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, "0")}:00`),
      combo: [
        { name: "Players", type: "bar", data: [4, 3, 2, 2, 1, 2, 5, 9, 14, 18, 22, 25, 27, 29, 31, 30, 33, 38, 44, 47, 42, 33, 20, 9] },
        { name: "TPS", type: "line", axis: "right", data: [20, 20, 20, 20, 20, 20, 20, 19.9, 19.8, 19.6, 19.2, 18.9, 18.7, 18.4, 18.1, 18.3, 17.8, 16.9, 15.2, 14.6, 16.1, 18.2, 19.6, 20] },
      ],
      traffic: [
        {
          name: "Requests",
          data: [120, 138, 131, 160, 210, 260, 340, 420, 480, 520, 505, 540,
                 610, 590, 560, 520, 480, 505, 470, 400, 330, 260, 190, 150],
        },
        {
          name: "Errors",
          axis: "right",
          color: "var(--color-danger)",
          data: [2, 1, 3, 2, 4, 3, 6, 8, 5, 12, 9, 7,
                 22, 18, 9, 6, 5, 4, 6, 3, 2, 2, 1, 1],
        },
      ],
      latency: [
        {
          name: "p95",
          data: [42, 45, 39, 51, 48, 62, 58, 71, 66, 59, 54, 47],
        },
        { name: "Budget", data: Array(12).fill(60), dashed: true, color: "var(--color-danger)" },
      ],
      months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
      period: "day",
      periods: [
        { value: "day", label: "Day" },
        { value: "week", label: "Week" },
      ],
      spendBy: {
        day: {
          labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
          series: [
            { name: "Compute", data: [46, 52, 49, 58, 61, 34, 29] },
            { name: "Storage", data: [14, 15, 15, 16, 17, 17, 18] },
            { name: "Egress", data: [9, 12, 8, 15, 18, 6, 5] },
          ],
        },
        week: {
          labels: ["W1", "W2", "W3", "W4", "W5", "W6", "W7"],
          series: [
            { name: "Compute", data: [320, 340, 310, 380, 420, 460, 410] },
            { name: "Storage", data: [90, 95, 120, 118, 140, 160, 172] },
            { name: "Egress", data: [40, 62, 55, 80, 74, 96, 88] },
          ],
        },
      },
      gapped: [
        { name: "Sensor", data: [12, 15, null, null, 22, 19, 24, 30, null, 27, 31, 28] },
      ],
      netFlow: [
        { name: "Net change", data: [18, -7, 24, -12, 9, 31, -4, 15] },
      ],
      weeks: ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8"],
      slo: [
        { value: 60, label: "SLO 60 ms", color: "var(--color-danger)" },
        { value: 40, to: 50, label: "Target band", color: "var(--color-action)" },
      ],
      releases: [
        { at: "Mar", label: "v2.1" },
        { at: "Aug", label: "Incident", color: "var(--color-danger)" },
      ],
      picked: "right-click a point →",
      pointMenu: (point: { label: string; values: (number | null)[] }) => [
        { label: `Inspect ${point.label}`, icon: "lucide:search" },
        { label: "Compare with last week", icon: "lucide:git-compare" },
        {
          label: "Copy value",
          icon: "lucide:copy",
          shortcut: "⌘C",
          separatorBefore: true,
        },
      ],
    }),
  template: `<div class="flex w-full max-w-3xl flex-col gap-10">
  <LpChart type="bar" title="Players and TPS" :series="combo" :labels="hours" :height="200" />
  <LpChart
    type="bar"
    bar-style="soft"
    title="Voice this week"
    subtitle="Norm 3 h a day; the rest of the week hatched"
    :series="[{ name: 'Hours', data: [2.5, 3.4, 1.2, 4.6, null, null, null] }]"
    :labels="['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']"
    :future="4"
    :thresholds="[{ value: 3, label: 'Norm', color: 'var(--color-muted)' }]"
    :show-legend="false"
    unit=" h"
    :height="180"
  />
  <label class="flex items-center gap-2 text-sm text-muted"><LpSwitch v-model="loading" /> Loading</label>
  <LpChart
    type="area"
    :loading="loading"
    :series="traffic"
    :labels="hours"
    title="Edge traffic"
    subtitle="Errors sit on their own axis — a shared one would flatten them"
    right-unit=" err"
    :height="220"
    :menu-items="pointMenu"
    ref="edge"
    @point-click="picked = 'clicked ' + $event.label"
  >
    <template #actions>
      <div class="flex gap-1">
        <LpButton size="xs" variant="ghost" @click="$refs.edge.exportCsv()">CSV</LpButton>
        <LpButton size="xs" variant="ghost" @click="$refs.edge.exportPng()">PNG</LpButton>
      </div>
    </template>
  </LpChart>
  <span class="-mt-6 text-xs text-muted">{{ picked }} · right-click the plot for a point menu</span>

  <LpChart
    type="line"
    :loading="loading"
    :series="latency"
    :labels="months"
    title="Response time"
    unit=" ms"
    show-points
    :height="200"
  />

  <LpChart
    type="bar"
    :loading="loading"
    :series="spendBy[period].series"
    :labels="spendBy[period].labels"
    stacked
    title="Infrastructure spend"
    subtitle="Hover a column, or Tab in and use the arrows"
    unit=" €"
    :height="200"
  >
    <template #actions>
      <LpSegmented v-model="period" :options="periods" size="sm" aria-label="Period" />
    </template>
  </LpChart>

  <LpChart
    type="bar"
    :series="netFlow"
    :labels="weeks"
    title="Net flow"
    subtitle="Bars below the baseline round downward"
    unit=" GB"
    :height="180"
  />

  <!-- Reference lines and bands sit over the data; markers pin events to an x
       label. Tab into the plot and use the arrow keys: the live readout is what
       a screen reader hears. data-table adds a visually hidden table. -->
  <LpChart
    type="line"
    :series="[latency[0]]"
    :labels="months"
    :thresholds="slo"
    :markers="releases"
    title="Thresholds and markers"
    subtitle="Tab into the plot, then use the arrow keys, Home and End"
    unit=" ms"
    show-points
    data-table
    :height="200"
  />

  <LpChart
    type="line"
    :series="gapped"
    :labels="months"
    title="Gaps stay gaps"
    subtitle="null breaks the line instead of drawing through it"
    show-points
    :height="180"
  />
</div>`,
  thumb: `<div class="w-72">
  <LpChart type="area" :series="[{ ...traffic[0], data: [...traffic[0].data.slice(tShift), ...traffic[0].data.slice(0, tShift)] }]" :labels="hours" :height="140" :show-legend="false" :y-ticks="3" />
</div>`,
  thumbLoop: { every: 2200, frames: [{ tShift: 0 }, { tShift: 4 }, { tShift: 8 }] },
} satisfies EntryDef
