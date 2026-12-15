<script setup lang="ts">
import { LpAppShell, LpPage, LpTabs, type SidebarItem } from "../../src"

const params = new URLSearchParams(location.search)
const items: SidebarItem[] = [{ id: "/a", label: "Alpha" }]
const tabs = [{ value: "console", label: "Console" }]
</script>

<template>
  <LpAppShell :items="items" path="/a" :scroll="params.has('region') ? 'region' : undefined">
    <LpPage title="Server" width="full">
      <template #tabs><LpTabs model-value="console" :items="tabs" /></template>
      <div class="h-(--lp-body-height) rounded-card border border-line" data-testid="filler" />
    </LpPage>
  </LpAppShell>
</template>
