<script setup lang="ts">
import { ref } from "vue"
import { LpAutocomplete, LpButton, LpContextMenu, LpDropdownMenu, LpTabs } from "../../src"

const tab = ref("a")
const tabs = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" },
]
const items = [{ label: "Rename" }, { label: "Delete", danger: true }]
const city = ref("")
const cities = ["Kyiv", "Lviv", "Odesa"]
</script>

<template>
  <div class="flex flex-col items-start gap-6 p-6">
    <LpTabs v-model="tab" :items="tabs" label="Sections" :ui="{ trigger: 'uppercase' }">
      <template #tab="{ item, active }"><span data-testid="own-tab">{{ item.label }}{{ active ? " •" : "" }}</span></template>
    </LpTabs>
    <LpDropdownMenu :items="items" side="right" align="start" class="w-64" :ui="{ item: 'py-3' }">
      <template #trigger><LpButton>Menu</LpButton></template>
      <template #header><p data-testid="menu-header" class="px-2 text-xs">Header</p></template>
      <template #item="{ item }"><span data-testid="own-item">» {{ item.label }}</span></template>
    </LpDropdownMenu>
    <LpContextMenu :items="items" :ui="{ panel: 'min-w-80' }">
      <div data-testid="ctx-target" class="h-16 w-40 border border-line">Right-click me</div>
      <template #footer><p data-testid="ctx-footer" class="px-2 text-xs">Footer</p></template>
    </LpContextMenu>
    <LpAutocomplete v-model="city" :options="cities" aria-label="City" :ui="{ panel: 'w-96' }">
      <template #option="{ option }"><span data-testid="own-city">🏙 {{ option.label ?? option.value }}</span></template>
      <template #empty="{ query }"><span data-testid="own-city-empty">No “{{ query }}”</span></template>
    </LpAutocomplete>
  </div>
</template>
