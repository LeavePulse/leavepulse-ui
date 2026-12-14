<script setup lang="ts">
import { ref } from "vue"
import { LpBadge, LpCodeBlock, LpPie, LpPipeline, LpStatus, LpTable, type ContextMenuItemDef, type TableColumn } from "../../src"

interface Server extends Record<string, unknown> {
  id: string
  name: string
  players: number
  state: "online" | "offline"
}
const columns: TableColumn<Server>[] = [
  { key: "name", label: "Name" },
  { key: "players", label: "Players" },
  { key: "state", label: "State" },
]
const rows: Server[] = [
  { id: "s1", name: "Lobby", players: 12, state: "online" },
  { id: "s2", name: "Survival", players: 40, state: "offline" },
]
const restarted = ref("")
const rowMenu = (row: Server) => [{ label: "Restart", icon: "lucide:rotate-ccw", onSelect: () => (restarted.value = row.id) }]
const ownCopyMenu = (row: Server) => [
  { label: "Restart", icon: "lucide:rotate-ccw", onSelect: () => (restarted.value = row.id) },
  { label: "Copy", icon: "lucide:copy", children: [{ label: "Server ID", onSelect: () => (restarted.value = `id:${row.id}`) }] },
]
const editCopies = (items: ContextMenuItemDef[], row: Server) => [
  ...items.filter((item) => item.label !== "Copy row as JSON"),
  { label: "Copy address", onSelect: () => (restarted.value = `addr:${row.id}`) },
]

const wrap = ref(false)
const code = "const a = 1\nconst b = 2\nconsole.log(a + b)"

const retried = ref("")
const steps = [
  { key: "build", label: "Build", status: "success" as const, duration: 4000 },
  { key: "test", label: "Test", status: "failed" as const, duration: 9000 },
  { key: "deploy", label: "Deploy", status: "pending" as const },
]

const tagged = ref("")
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <button type="button" data-testid="before">before</button>

    <LpTable data-testid="table" :columns="columns" :rows="rows" row-key="id" :row-menu="rowMenu">
      <template #cell-state="{ row }"><LpStatus :state="(row as Server).state" /></template>
    </LpTable>
    <LpTable data-testid="table-copies" :columns="columns" :rows="rows" row-key="id" :row-menu="ownCopyMenu" :row-copies="editCopies" />
    <p data-testid="restarted">{{ restarted }}</p>

    <LpCodeBlock v-model:wrap="wrap" data-testid="code" :model-value="code" lang="ts" title="sum.ts" line-numbers />
    <p data-testid="wrap">{{ wrap }}</p>

    <LpPipeline data-testid="pipeline" :steps="steps" @retry="(step) => (retried = step.key ?? '')" />
    <p data-testid="retried">{{ retried }}</p>

    <LpBadge data-testid="badge" tone="success" :menu-items="[{ label: 'Tag it', onSelect: () => (tagged = 'yes') }]">beta</LpBadge>
    <p data-testid="tagged">{{ tagged }}</p>

    <LpPie
      data-testid="pie"
      title="Versions"
      :show-legend="false"
      :animate="false"
      :slices="[{ label: '1.20', value: 60 }, { label: '1.19', value: 40 }]"
    />
  </div>
</template>
