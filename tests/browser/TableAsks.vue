<script setup lang="ts">
import { ref } from "vue"
import { LpDataList, LpDiff, LpTable, showNothing, type TableColumn, type TableFilters, type TablePage, type TableQuery } from "../../src"

/* 1. A server-backed table whose page arrives when the test says so. */
type Server = { id: number; name: string; owner: string | null; note: string | null }
const served: Server[] = [
  { id: 1, name: "alpha", owner: null, note: "" },
  { id: 2, name: "beta", owner: "ana", note: null },
]
let release: (() => void) | undefined
const queries = ref<TableQuery[]>([])
function load(query: TableQuery): Promise<TablePage<Server>> {
  queries.value = [...queries.value, query]
  return new Promise((resolve) => (release = () => resolve({ rows: served, total: served.length })))
}
const serverColumns: TableColumn<Server>[] = [
  { key: "name", label: "Name" },
  { key: "owner", label: "Owner" },
  { key: "note", label: "Note", emptyCell: "n/a" },
]
const loadingLog = ref<boolean[]>([])
const table = ref<{ loading: boolean; reload: () => void } | null>(null)
const exposed = ref("")

/* 2. A client table with a filterable column, its filters held by the page. */
type Job = { id: number; status: string; slot: string | null }
const jobs = ref<Job[]>([
  { id: 1, status: "open", slot: null },
  { id: 2, status: "closed", slot: "x" },
  { id: 3, status: "open", slot: "" },
])
const filters = ref<TableFilters>({})
const jobColumns: TableColumn<Job>[] = [
  { key: "id", label: "Id" },
  { key: "status", label: "Status", filterable: true },
  { key: "slot", label: "Slot" },
]
function addNew() {
  jobs.value = [...jobs.value, { id: 4, status: "new", slot: "y" }]
}
</script>

<template>
  <div class="flex flex-col gap-8 p-6">
    <section data-testid="server">
      <LpTable
        ref="table"
        :columns="serverColumns"
        :load="load"
        :debounce="0"
        row-key="id"
        empty-cell="—"
        @update:loading="(v) => loadingLog.push(v)"
      >
        <template #cell-name="{ value }"><b>{{ value }}</b></template>
      </LpTable>
      <button type="button" data-testid="release" @click="release?.()">release</button>
      <button type="button" data-testid="reload" @click="table?.reload()">reload</button>
      <button type="button" data-testid="read" @click="exposed = String(table?.loading)">read</button>
      <span data-testid="log">{{ loadingLog.join(",") }}</span>
      <span data-testid="exposed">{{ exposed }}</span>
    </section>

    <section data-testid="jobs">
      <LpTable v-model:filters="filters" :columns="jobColumns" :rows="jobs" row-key="id" empty-cell="—" />
      <button type="button" data-testid="add-new" @click="addNew">add new</button>
      <button type="button" data-testid="set-nothing" @click="filters = { status: showNothing() }">nothing</button>
      <button type="button" data-testid="set-legacy" @click="filters = { status: ['open', 'closed'] }">legacy</button>
      <span data-testid="filters">{{ JSON.stringify(filters) }}</span>
    </section>

    <section data-testid="datalist">
      <LpDataList
        mono-labels
        :items="[
          { label: 'max_players', value: 20 },
          { label: 'JAVA_OPTS', value: '-Xmx4G', mono: true },
          { label: 'Region', value: 'Frankfurt', monoLabel: false },
        ]"
      />
      <LpDataList data-testid="plain-list" :items="[{ label: 'Plain', value: 1 }, { label: 'key_name', value: 2, monoLabel: true }]" />
    </section>

    <section data-testid="diffs" class="flex flex-col gap-4">
      <LpDiff data-testid="diff-split" title="server.properties" mode="split" side-labels toggle :before="'a=1\nb=2'" :after="'a=1\nb=3'" />
      <LpDiff data-testid="diff-unified" title="config" before-label="Saved" after-label="Draft" before="x" after="y" />
      <LpDiff data-testid="diff-plain" title="plain" before="x" after="y" />
    </section>
  </div>
</template>
