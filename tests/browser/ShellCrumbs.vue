<script setup lang="ts">
import { LpAppShell, LpButton, LpSoundToggle, LpThemeSwitcher, type Crumb, type SidebarItem } from "../../src"

/* The preview's own header, uncollapsed: search, a look picker, the sound split button and the theme pill. */
const params = new URLSearchParams(location.search)
const current = params.get("current") ?? "Segmented"
const items: SidebarItem[] = [{ id: "/forms", label: "Forms" }]
const crumbs: Crumb[] = [{ label: "Components", href: "#" }, { label: "Forms", href: "#" }, { label: current }]
</script>

<template>
  <LpAppShell :items="items" path="/forms" :breadcrumbs="crumbs">
    <template #header-actions>
      <LpButton variant="ghost" size="sm" icon="lucide:search" aria-label="Search" />
      <LpButton variant="ghost" size="sm" icon="lucide:paintbrush" aria-label="Look" />
      <LpSoundToggle />
      <LpThemeSwitcher variant="pill" :system="{ light: 'Light', dark: 'Dark' }" />
    </template>
    <p data-test="page">Page</p>
  </LpAppShell>
</template>
