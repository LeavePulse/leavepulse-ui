<script setup lang="ts">
import { LpBreadcrumbs, LpInspector, LpSidebar } from "../../src"

const sections = [
  { title: "Main", items: [{ id: "home", label: "Home", icon: "lucide:house" }, { id: "servers", label: "Servers", icon: "lucide:server", children: [{ id: "eu", label: "EU" }] }] },
]
const crumbs = [{ label: "Home", href: "#" }, { label: "Servers", href: "#" }, { label: "eu-1" }]
</script>

<template>
  <div class="flex h-[600px] gap-6 p-6">
    <LpSidebar :sections="sections" model-value="home" :ui="{ section: 'normal-case text-brand', row: 'py-3', pill: 'bg-action-soft' }">
      <template #section="{ section }"><span data-testid="own-section">★ {{ section.title }}</span></template>
    </LpSidebar>
    <div class="flex flex-col gap-6">
      <LpBreadcrumbs :items="crumbs" separator="lucide:slash" :ui="{ current: 'font-bold' }">
        <template #item="{ item, last }"><span data-testid="own-crumb">{{ item.label }}{{ last ? " ◂" : "" }}</span></template>
      </LpBreadcrumbs>
      <LpInspector title="eu-1" :sections="[{ key: 'facts', title: 'Facts', items: [{ label: 'CPU', value: '8' }] }]" :ui="{ header: 'border-b border-line' }" class="h-80 w-80">
        <template #header><p data-testid="own-inspector-header">🖥 eu-1</p></template>
        <template #section-title="{ section }"><span data-testid="own-section-title">{{ section.title }}:</span></template>
      </LpInspector>
    </div>
  </div>
</template>
