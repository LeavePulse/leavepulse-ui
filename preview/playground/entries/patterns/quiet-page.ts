import { reactive } from "vue"
import { graphiteLook } from "../../../../src/look-graphite"
import {
  LpButton,
  LpChart,
  LpFilterBar,
  LpInsight,
  LpPage,
  LpPersonRow,
  LpRatingSummary,
  LpSection,
  LpSegmented,
  LpStat,
  LpStatGroup,
  LpTabs,
} from "../../../../src"
import { ConfigScope } from "../../demos"
import type { EntryDef } from "../shared"

const PEOPLE = [
  ["Mira", 18.4], ["Oren", 16.2], ["Sana", 15.9], ["Ivo", 14.1], ["Lex", 12.7], ["Rafe", 9.2], ["Juno", 8.8], ["Kai", 7.5], ["Noor", 6.1], ["Bo", 4.4],
] as const

export default {
  name: "A quiet page",
  description:
    "The pieces of the graphite look together, the way a staff tool lays out a person's week: LpPage (`grid` width, one primary action, the rest in \"…\"), LpTabs with `overflow=\"more\"`, LpFilterBar, an LpInsight that says what the numbers mean and offers the fix, an LpStatGroup of tiles with deltas, a soft bar chart with the rest of the week hatched and the norm as a line, a soft bar chart by hour with the thin hours in the danger colour, the goal as a line and the shift as a band, LpRatingSummary, and LpPersonRow with the reader's own row pinned. Drawn under `graphiteLook` whatever the preview's look; pick the Graphite theme in the theme studio for its palette.",
  components: { ConfigScope, LpPage, LpButton, LpTabs, LpFilterBar, LpInsight, LpStatGroup, LpStat, LpChart, LpRatingSummary, LpPersonRow, LpSection, LpSegmented },
  state: () =>
    reactive({
      graphiteLook,
      tab: "overview",
      tabs: [
        { value: "overview", label: "Overview" },
        { value: "activity", label: "Activity" },
        { value: "discipline", label: "Discipline", badge: 1 },
        { value: "history", label: "History" },
        { value: "reviews", label: "Reviews" },
        { value: "actions", label: "Actions" },
        { value: "keycards", label: "Keycards" },
      ],
      search: "",
      filters: { scope: "tracked" } as Record<string, unknown>,
      filterDefs: [
        { key: "scope", label: "Channels", inline: true, options: [{ value: "tracked", label: "Counted" }, { value: "all", label: "All" }] },
        { key: "branch", label: "Branch", kind: "many", options: [{ value: "support", label: "Support" }, { value: "events", label: "Events" }] },
      ],
      period: "week",
      periods: [{ value: "week", label: "Week" }, { value: "month", label: "Month" }, { value: "quarter", label: "Quarter" }],
      people: PEOPLE.map(([name, hours]) => ({ name, hours })),
      hours: Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0")),
      coverage: [2, 1, 1, 0, 0, 0, 0, 1, 2, 3, 3, 4, 4, 5, 5, 4, 5, 6, 7, 8, 7, 6, 4, 3],
    }),
  template: `<ConfigScope :look="graphiteLook">
<div class="w-full">
<LpPage title="Rafe" description="Support · Senior since March · on shift now" width="grid" :menu="[{ label: 'Open in journal', icon: 'lucide:scroll-text' }, { label: 'Export week', icon: 'lucide:download' }]">
  <template #actions><LpButton variant="solid" icon="lucide:send">Message</LpButton></template>
  <template #tabs><LpTabs v-model="tab" :items="tabs" overflow="more" label="Profile" /></template>
  <template #toolbar>
    <LpFilterBar v-model="filters" v-model:search="search" :filters="filterDefs" search-placeholder="Search channels">
      <template #view><LpSegmented v-model="period" :options="periods" size="sm" /></template>
    </LpFilterBar>
  </template>
  <LpInsight icon="lucide:clock-alert" tone="warning" title="2 h 10 min short of this week's norm" detail="Best window: today from 20:00, his usual time" action="Remind in DM" action-icon="lucide:send" />
  <div class="grid gap-6 lg:grid-cols-[1fr_22rem]">
    <div class="flex min-w-0 flex-col gap-6">
      <LpStatGroup title="Voice" icon="lucide:mic">
        <LpStat label="This week" icon="lucide:clock" value="11 h 40 min" :delta="-8" delta-suffix="%" hint="Norm 14 h" />
        <LpStat label="Daily average" value="2 h 55 min" :delta="0.4" delta-suffix=" h" />
        <LpStat label="Best day" value="Thursday" hint="4 h 40 min" />
      </LpStatGroup>
      <div class="rounded-card bg-surface-raised p-5">
        <LpSection level="eyebrow" icon="lucide:chart-column" title="Activity" class="mb-3" />
        <LpChart type="bar" bar-style="soft" :series="[{ name: 'Hours', data: [2.5, 3.4, 1.2, 4.6, null, null, null] }]" :labels="['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']" :future="4" :thresholds="[{ value: 2, label: 'Norm' }]" :show-legend="false" unit=" h" :height="170" />
      </div>
      <div class="rounded-card bg-surface-raised p-5">
        <LpSection level="eyebrow" icon="lucide:sun-moon" title="Coverage by hour" class="mb-3" />
        <LpChart type="bar" bar-style="soft" :series="[{ name: 'People', data: coverage.map((v) => (v < 2 ? { y: v, color: 'var(--color-danger)' } : v)) }]" :labels="hours" :thresholds="[{ value: 2, label: 'Goal' }]" :bands="[{ from: 19, to: 22, label: 'His shift' }]" :show-legend="false" :height="150" />
      </div>
    </div>
    <div class="flex min-w-0 flex-col gap-6">
      <div class="rounded-card bg-surface-raised p-5">
        <LpSection level="eyebrow" icon="lucide:star" title="Reviews" :count="61" class="mb-4" />
        <LpRatingSummary :counts="{ 5: 41, 4: 12, 3: 4, 2: 1, 1: 3 }" :delta="0.2" />
      </div>
      <div class="rounded-card bg-surface-raised p-3">
        <LpSection level="eyebrow" icon="lucide:trophy" title="Top of the week" class="mb-1 px-2 pt-2" />
        <div class="max-h-72 overflow-y-auto">
          <LpPersonRow v-for="p in people" :key="p.name" :name="p.name" :handle="'@' + p.name.toLowerCase()" :identicon="p.name" :value="p.hours.toFixed(1) + ' h'" :you="p.name === 'Rafe'" :pinned="p.name === 'Rafe'" size="sm" href="#" />
        </div>
      </div>
    </div>
  </div>
</LpPage>
</div>
</ConfigScope>`,
} satisfies EntryDef
