<script setup lang="ts">
import { ref } from "vue"
import { applyTheme, dark, light, LpConfigProvider, LpTimeLanes, type TimeLane, type TimeLaneItem } from "../../src"
const MIN = 60_000
const HOUR = 60 * MIN
const now = Date.UTC(2026, 11, 30, 14, 32)
const at = (min: number) => now + min * MIN
const query = new URLSearchParams(location.search)
applyTheme(query.has("light") ? light : dark)
const active = ref<string | number | null>(null)
const picked = ref("")
const loading = ref(query.has("loading"))
const lanes = ref<TimeLane[]>([
  { id: "desk", label: "Desktop", note: "Full test run", tone: "success", items: [
    { id: "early", label: "Lint", start: at(-70), end: at(-41), look: "line", tone: "neutral" },
    { id: "failed", label: "Sign-in tests", start: at(-27), end: at(-14), look: "line", tone: "danger", note: "2 of 214 failed" },
    { id: "run", label: "Full test run", start: at(-12), end: at(12), tone: "success", progress: "time" },
    { id: "next", label: "Settings window", start: at(13), end: at(30), look: "plan", tone: "neutral" },
  ] },
  { id: "mini", label: "Mini with a rather long name of its own", items: [
    { id: "open", label: "Building", start: at(-20) },
    { id: "over", label: "Beside it", start: at(-10), end: at(20), tone: "warning", progress: 0.25 },
    { id: "gone", label: "Long ago", start: at(-300), end: at(-200) },
  ] },
  { id: "free", label: "Free", items: [] },
  { id: "shut", label: "Laptop", note: "Taken by you", tone: "neutral", items: [{ id: "block", label: "Taken by you", start: at(-18), end: at(90), look: "blocked", tone: "neutral" }] },
])
const pick = (item: TimeLaneItem, lane: TimeLane) => (picked.value = `${lane.id}/${item.id}`)
const itemMenu = (item: TimeLaneItem) => (item.look === "blocked" ? [] : [{ label: "Stop", onSelect: () => (picked.value = `stop ${item.id}`) }])
const laneMenu = (lane: TimeLane) => [{ label: "Take it", onSelect: () => (picked.value = `take ${lane.id}`) }]
const DAY = 24 * HOUR
const rota: TimeLane[] = [
  { id: 1, label: "Mia", icon: "lucide:user", items: [{ id: "m1", label: "On call", start: Date.UTC(2026, 11, 21), end: Date.UTC(2026, 11, 28), tone: "brand" }] },
  { id: 2, label: "Oleh", icon: "lucide:user", items: [{ id: "o1", label: "On call", start: Date.UTC(2026, 11, 28), end: Date.UTC(2027, 0, 4), tone: "warning" }] },
]
Object.assign(window, { lanes, active, loading })
</script>

<template>
  <LpConfigProvider :config="{ time: { timeZone: 'UTC', hourCycle: 24, locale: 'en-GB' } }">
    <main class="flex min-h-screen flex-col gap-10 bg-surface p-6 text-ink" :dir="query.has('rtl') ? 'rtl' : undefined">
      <LpTimeLanes v-model:active="active" data-testid="jobs" label="Machines" :lanes="lanes" :now="now" :around="[-50 * MIN, 40 * MIN]" :loading="loading" :item-menu="itemMenu" :lane-menu="laneMenu" @select="pick" />
      <LpTimeLanes data-testid="rota" label="Rota" :lanes="rota" :now="now" :from="Date.UTC(2026, 11, 20)" :to="Date.UTC(2026, 11, 20) + 16 * DAY" gridlines density="compact" name-width="7rem" />
      <LpTimeLanes data-testid="none" :lanes="[]" />
      <p data-testid="picked">{{ picked }}</p>
    </main>
  </LpConfigProvider>
</template>
