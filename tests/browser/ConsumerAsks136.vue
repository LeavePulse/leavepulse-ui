<script setup lang="ts">
import { applyTheme, dark, light, LpChart, LpDataList, LpSection, LpTable, LpTerminal } from "../../src"

const query = new URLSearchParams(location.search)
const part = query.get("part")
applyTheme(query.has("light") ? light : dark)

const columns = Array.from({ length: 9 }, (_, i) => ({ key: `c${i}`, label: `Column number ${i}` }))
const rows = [{ id: "1", ...Object.fromEntries(columns.map((column) => [column.key, "some-longer-value"])) }]
const chart = { labels: Array.from({ length: 12 }, (_, i) => `Month ${i}`), series: [{ name: "Visits", data: Array.from({ length: 12 }, (_, i) => i * 7) }] }
const facts = [
  { label: "Region", value: "Frankfurt" },
  { label: "Rolls", value: "Frankfurt, Amsterdam, Warsaw and Helsinki" },
  { label: "Copied", value: "Frankfurt, Amsterdam, Warsaw and Helsinki", copyable: true },
  { label: "Long", value: "A value longer than a rolling one, which is why it is plain text on several lines." },
  { label: "Drawn", key: "drawn" },
]
const tones = [undefined, "muted", "success", "danger", "warning", "info", "brand"]
</script>

<template>
  <div v-if="part === 'section'" class="grid gap-4 p-4" data-test="page">
    <LpSection title="Table"><LpTable :columns="columns" :rows="rows" row-key="id" /></LpSection>
    <LpSection title="Chart"><LpChart v-bind="chart" type="line" :height="160" /></LpSection>
    <LpSection title="Wide"><div class="overflow-x-auto"><div class="h-4 w-[900px]" /></div></LpSection>
  </div>
  <div v-else-if="part === 'facts'" class="w-80 p-2">
    <LpDataList :items="facts" layout="horizontal">
      <template #value-drawn><div>First line</div><div>Second line</div></template>
    </LpDataList>
  </div>
  <LpTerminal v-else class="m-4 w-96" :speed="1" :lines="[{ type: 'command', text: 'x', delay: 1 }, ...tones.map((tone) => ({ type: 'output' as const, text: tone ?? 'plain', tone, delay: 1 }))]" />
</template>
