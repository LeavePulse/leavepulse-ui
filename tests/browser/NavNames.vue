<script setup lang="ts">
import { reactive, ref } from "vue"
import { applyTheme, dark, light, LpButton, LpDropdownMenu, LpSidebar } from "../../src"

applyTheme(new URLSearchParams(location.search).has("light") ? light : dark)

/* Headings that are names people gave, the phone drawer, and a menu of picks and ticks. */
const sections = [
  { title: "Survival", items: [{ id: "home", label: "Overview", icon: "lucide:house" }, { id: "files", label: "Files", icon: "lucide:folder" }] },
  { title: "Friday games", collapsible: true, badge: 3, items: [{ id: "maps", label: "Maps", icon: "lucide:map" }, { id: "people", label: "People", icon: "lucide:users" }] },
]
const open = ref(false)
const state = reactive({ picked: "name", hidden: false, sizes: true })
const items = () => [
  { label: "By name", selected: state.picked === "name", onSelect: () => (state.picked = "name") },
  { label: "By date", selected: state.picked === "date", onSelect: () => (state.picked = "date") },
  { label: "By kind", icon: "lucide:shapes", selected: state.picked === "kind", onSelect: () => (state.picked = "kind") },
  { label: "By colour", swatch: "var(--color-brand)", selected: state.picked === "colour", onSelect: () => (state.picked = "colour") },
  { label: "Hidden files", checked: state.hidden, separatorBefore: true, onSelect: () => (state.hidden = !state.hidden) },
  { label: "Sizes", checked: state.sizes, onSelect: () => (state.sizes = !state.sizes) },
]
</script>

<template>
  <div class="flex h-[520px] gap-6 bg-surface p-6 text-ink">
    <LpSidebar v-model:open="open" responsive :sections="sections" model-value="files" />
    <div class="flex items-start gap-3">
      <LpButton data-testid="open" @click="open = true">Open menu</LpButton>
      <LpDropdownMenu :items="items()"><template #trigger><LpButton variant="outline">View</LpButton></template></LpDropdownMenu>
    </div>
  </div>
</template>
