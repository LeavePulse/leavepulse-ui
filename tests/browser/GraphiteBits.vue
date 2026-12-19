<script setup lang="ts">
import { reactive, ref } from "vue"
import {
  applyTheme,
  graphite,
  graphiteLight,
  LpButton,
  LpChart,
  LpFilterBar,
  LpInput,
  LpInsight,
  LpObjectRow,
  LpObjectRowGroup,
  LpPage,
  LpPersonRow,
  LpRatingSummary,
  LpSection,
  LpSegmented,
  LpStat,
  LpStatGroup,
  LpTabs,
  provideLpConfig,
  type FilterBarValue,
} from "../../src"
import { graphiteLook } from "../../src/look-graphite"

const params = new URLSearchParams(location.search)
applyTheme(params.get("mode") === "light" ? graphiteLight : graphite)
document.documentElement.dataset.lpMotion = "spring"
provideLpConfig({ look: graphiteLook })

const tab = ref(params.get("tab") ?? "overview")
const tabs = [
  { value: "overview", label: "Overview" },
  { value: "activity", label: "Activity" },
  { value: "discipline", label: "Discipline", badge: 1 },
  { value: "history", label: "History" },
  { value: "reviews", label: "Reviews" },
  { value: "actions", label: "Actions" },
  { value: "keycards", label: "Keycards" },
]
const tabsWidth = ref(params.get("tabs") ?? "")

const search = ref("")
const filters = ref<FilterBarValue>({})
const filterDefs = [
  { key: "scope", label: "Channels", inline: true, options: [{ value: "tracked", label: "Counted" }, { value: "all", label: "All" }] },
  { key: "branch", label: "Branch", kind: "many" as const, options: [{ value: "support", label: "Support" }, { value: "events", label: "Events" }] },
  { key: "vacation", label: "On vacation", kind: "toggle" as const },
  { key: "who", label: "Who", kind: "field" as const, text: (v: unknown) => `@${String(v)}` },
  {
    key: "action",
    label: "Action",
    options: [
      ...["Joined", "Left", "Muted", "Unmuted", "Banned", "Unbanned", "Kicked", "Renamed", "Moved", "Deafened", "Promoted", "Demoted"].map((label) => ({ value: label.toLowerCase(), label })),
      { value: "warning", label: "Warning issued", keywords: ["strike", "sanction"] },
    ],
  },
]
const server = ref("")
const period = ref("week")
const periods = [{ value: "week", label: "Week" }, { value: "month", label: "Month" }, { value: "quarter", label: "Quarter" }]
const names = ["Mira", "Oren", "Sana", "Ivo", "Lex", "Tamsin", "Juno", "Kai", "Noor", "Bo", "Cyra", "Dov", "Rafe", "Esme", "Finn", "Gaia", "Hugo", "Ines"]
const people = names.map((name, i) => ({ name, hours: 21 - i * 0.9 }))
const hours = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"))
const coverage = [2, 1, 1, 0, 0, 0, 0, 1, 2, 3, 3, 4, 4, 5, 5, 4, 5, 6, 7, 8, 7, 6, 4, 3]
const state = reactive({ reminded: 0, busy: false })
function remind() {
  state.busy = true
  setTimeout(() => {
    state.busy = false
    state.reminded++
  }, 300)
}
</script>

<template>
  <div class="min-h-screen bg-surface px-10 py-8 text-ink">
    <LpPage
      title="Rafe"
      description="Support · Senior since March · on shift now"
      width="grid"
      :menu="[{ label: 'Open in journal', icon: 'lucide:scroll-text' }, { label: 'Export week', icon: 'lucide:download' }]"
    >
      <template #actions><LpButton variant="solid" icon="lucide:send">Message</LpButton></template>
      <template #tabs>
        <div :style="tabsWidth ? { width: tabsWidth } : undefined" data-testid="tabs-box">
          <LpTabs v-model="tab" :items="tabs" overflow="more" label="Profile" />
        </div>
      </template>
      <template #toolbar>
        <LpFilterBar v-model="filters" v-model:search="search" :filters="filterDefs" search-placeholder="Search channels">
          <template #view><LpSegmented v-model="period" :options="periods" size="sm" /></template>
          <template #field-who="{ value, set }">
            <LpInput :model-value="typeof value === 'string' ? value : ''" placeholder="Name" aria-label="Who" @update:model-value="(v: string) => set(v || null)" />
          </template>
        </LpFilterBar>
        <output class="sr-only" data-testid="filters">{{ JSON.stringify({ search, ...filters }) }}</output>
      </template>
      <LpInsight
        icon="lucide:clock-alert"
        tone="warning"
        :title="state.reminded ? 'Reminder sent, 2 h 10 min to go' : '2 h 10 min short of this week\'s norm'"
        detail="Best window: today from 20:00, his usual time"
        action="Remind in DM"
        action-icon="lucide:send"
        :busy="state.busy"
        @action="remind"
      />
      <div class="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <div class="flex min-w-0 flex-col gap-6">
          <LpStatGroup title="Voice" icon="lucide:mic">
            <LpStat label="This week" icon="lucide:clock" value="11 h 40 min" :delta="-8" delta-suffix="%" hint="Norm 14 h" :animate-on-mount="false" />
            <LpStat label="Daily average" value="2 h 55 min" :delta="0.4" delta-suffix=" h" />
            <LpStat label="Best day" value="Thursday" hint="4 h 40 min" />
          </LpStatGroup>
          <div class="rounded-card bg-surface-raised p-5">
            <LpSection level="eyebrow" icon="lucide:chart-column" title="Activity" class="mb-3" />
            <LpChart
              type="bar"
              bar-style="soft"
              :series="[{ name: 'Hours', data: [2.5, 3.4, 1.2, 4.6, null, null, null] }]"
              :labels="['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']"
              :future="4"
              :thresholds="[{ value: 2, label: 'Norm' }]"
              :show-legend="false"
              :animate="false"
              unit=" h"
              :height="170"
            />
          </div>
          <div class="rounded-card bg-surface-raised p-5">
            <LpSection level="eyebrow" icon="lucide:sun-moon" title="Coverage by hour" class="mb-3" />
            <LpChart type="bar" bar-style="soft" :series="[{ name: 'People', data: coverage.map((v) => (v < 2 ? { y: v, color: 'var(--color-danger)' } : v)) }]" :labels="hours" :thresholds="[{ value: 2, label: 'Goal' }]" :bands="[{ from: 19, to: 22, label: 'His shift' }]" :show-legend="false" :height="150" :animate="false" />
          </div>
        </div>
        <div class="flex min-w-0 flex-col gap-6">
          <div class="rounded-card bg-surface-raised p-5">
            <LpSection level="eyebrow" icon="lucide:star" title="Reviews" :count="61" class="mb-4" />
            <LpRatingSummary :counts="{ 5: 41, 4: 12, 3: 4, 2: 1, 1: 3 }" :delta="0.2" />
          </div>
          <div class="rounded-card bg-surface-raised p-3">
            <LpSection level="eyebrow" icon="lucide:trophy" title="Top of the week" :count="people.length" class="mb-1 px-2 pt-2" />
            <div class="max-h-64 overflow-y-auto" data-testid="ranking">
              <LpPersonRow
                v-for="p in people"
                :key="p.name"
                :name="p.name"
                :handle="'@' + p.name.toLowerCase()"
                :identicon="p.name"
                :value="p.hours.toFixed(1) + ' h'"
                :you="p.name === 'Rafe'"
                :pinned="p.name === 'Rafe'"
                size="sm"
                href="#"
              />
            </div>
          </div>
          <div class="rounded-card bg-surface-raised p-3">
            <LpObjectRowGroup v-model="server" label="Server" data-testid="servers">
              <LpObjectRow option="fra" title="fra-1" sub="Frankfurt" selected-look="quiet" />
              <LpObjectRow option="ams" title="ams-3" sub="Amsterdam" disabled />
              <LpObjectRow option="hel" title="hel-2" sub="Helsinki" />
            </LpObjectRowGroup>
            <output class="sr-only" data-testid="server">{{ server }}</output>
          </div>
        </div>
      </div>
    </LpPage>
  </div>
</template>
