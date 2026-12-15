<script setup lang="ts">
import { ref } from "vue"
import { LpButton, LpContextMenu, LpDropdownMenu, LpPopover, LpSelect, type ContextMenuItemDef, type SelectOption } from "../../src"

const picked = ref("")
const many = (prefix: string): ContextMenuItemDef[] =>
  Array.from({ length: 40 }, (_, i) => ({ label: `${prefix} ${i + 1}`, onSelect: () => (picked.value = `${prefix} ${i + 1}`) }))
const menu: ContextMenuItemDef[] = [
  { label: "Show", children: many("Show") },
  { label: "Section", children: many("Section") },
  ...many("Item").slice(0, 3),
]
const tall = many("Row")
const kind = ref("")
const kinds: SelectOption[] = [{ value: "", label: "Any action" }, ...Array.from({ length: 50 }, (_, i) => ({ value: `k${i}`, label: `Kind ${i}` }))]
</script>

<template>
  <div class="flex flex-col items-start gap-4 p-6">
    <LpDropdownMenu :items="menu" title="Filters">
      <template #trigger><LpButton data-testid="menu-trigger">Filters</LpButton></template>
    </LpDropdownMenu>
    <LpDropdownMenu :items="tall">
      <template #trigger><LpButton data-testid="tall-trigger">Tall menu</LpButton></template>
    </LpDropdownMenu>
    <LpContextMenu :items="tall">
      <div data-testid="context-area" class="h-16 w-48 rounded-card border border-line">Right-click here</div>
    </LpContextMenu>
    <LpPopover>
      <template #trigger><LpButton data-testid="popover-trigger">Popover</LpButton></template>
      <div class="flex flex-col gap-2">
        <p v-for="n in 60" :key="n">Line {{ n }}</p>
      </div>
    </LpPopover>
    <LpSelect v-model="kind" :options="kinds" searchable size="sm" class="w-52" aria-label="Kind" />
    <p data-testid="picked">{{ picked }}</p>
  </div>
</template>
