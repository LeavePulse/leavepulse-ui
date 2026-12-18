<script setup lang="ts">
import { ref } from "vue"
import { LpChecklist, LpDataList, LpScrollArea, LpTable } from "../../src"

const done = ref<string[]>([])
const steps = Array.from({ length: 1000 }, (_, i) => ({
  id: `step-${i}`,
  label: `Step ${i + 1}`,
  description: i % 5 === 0 ? "A note that makes this step taller than the estimate." : undefined,
}))
const facts = Array.from({ length: 1000 }, (_, i) => ({
  key: `fact-${i}`,
  label: `node_${i}`,
  value: i % 7 === 0 ? "A value long enough to wrap over two lines in this narrow column of the list" : `10.0.${i >> 8}.${i & 255}`,
}))
const columns = [{ key: "name", label: "Server" }, { key: "region", label: "Region" }]
const servers = Array.from({ length: 1000 }, (_, i) => ({ name: `srv-${i}`, region: ["Kyiv", "Warsaw"][i % 2] }))
</script>

<template>
  <div class="grid grid-cols-4 gap-4 p-4">
    <LpChecklist v-model="done" :items="steps" :virtual-estimate="30" class="h-96 overflow-y-auto" data-testid="steps" />
    <LpScrollArea class="h-96 w-72" data-testid="facts">
      <LpDataList :items="facts" divided :virtual-estimate="30" />
    </LpScrollArea>
    <div class="h-96 overflow-y-auto" data-testid="list">
      <LpTable :columns="columns" :rows="servers" row-key="name" layout="list" :virtual-row-height="56" />
    </div>
    <LpTable class="h-96" :columns="columns" :rows="servers" row-key="name" :virtual-row-height="40" sticky-header data-testid="table" />
  </div>
  <LpDataList class="w-96 p-4" :items="facts" :virtual-row-height="41" layout="horizontal" data-testid="page" />
</template>
