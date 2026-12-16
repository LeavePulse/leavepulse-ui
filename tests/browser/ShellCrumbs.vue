<script setup lang="ts">
import { LpAppShell, LpButton, type Crumb, type SidebarItem } from "../../src"

const params = new URLSearchParams(location.search)
const current = params.get("current") ?? "Segmented"
const items: SidebarItem[] = [{ id: "/forms", label: "Forms" }]
const crumbs: Crumb[] = [{ label: "Components", href: "#" }, { label: "Forms", href: "#" }, { label: current }]
</script>

<template>
  <LpAppShell :items="items" path="/forms" :breadcrumbs="crumbs">
    <template #header-actions>
      <LpButton variant="ghost" size="sm" icon="lucide:search">Search</LpButton>
      <LpButton variant="ghost" size="sm" icon="lucide:paintbrush" aria-label="Look" />
      <LpButton variant="ghost" size="sm" icon="lucide:volume-x" aria-label="Sound" />
      <LpButton variant="soft" size="sm" icon="lucide:moon">Dark</LpButton>
    </template>
    <p data-test="page">Page</p>
  </LpAppShell>
</template>
