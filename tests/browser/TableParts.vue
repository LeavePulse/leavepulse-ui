<script setup lang="ts">
import { ref } from "vue"
import { LpTable, type TableColumn } from "../../src"

type Job = { id: string; name: string; state: string }
const rows = ref<Job[]>([
  { id: "1", name: "Build", state: "ok" },
  { id: "2", name: "Deploy", state: "failed" },
])
const columns: TableColumn<Job>[] = [
  { key: "name", label: "Name", sortable: true, headerClass: "text-brand" },
  { key: "state", label: "State", class: "font-mono" },
]
const none = ref<Job[]>([])
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <LpTable :rows="rows" :columns="columns" class="gap-8" data-testid="jobs" :row-class="(row) => (row.state === 'failed' ? 'text-danger' : undefined)" :ui="{ cell: 'py-1' }">
      <template #header-state>Status ⓘ</template>
    </LpTable>
    <LpTable :rows="none" :columns="columns" data-testid="empty-table">
      <template #empty><p data-testid="own-table-empty">No jobs yet</p></template>
    </LpTable>
  </div>
</template>
