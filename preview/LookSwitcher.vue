<script setup lang="ts">
/*
 * The header's look picker: how the whole preview is drawn (icons, motion,
 * loaders, sounds), over whichever theme is on. Beside the theme switcher and
 * the sound toggle, the three are the site's "how it looks and sounds".
 */
import { computed } from "vue"
import { LpButton, LpDropdownMenu, LpIcon, type MenuItem } from "../src"
import { LOOKS, previewLook } from "./previewLook"

const current = computed(() => LOOKS.find((l) => l.id === previewLook.value) ?? LOOKS[0])
const items = computed<MenuItem[]>(() =>
  LOOKS.map((l) => ({
    label: `${l.label} · ${l.note}`,
    icon: l.id === "pixel" ? "lucide:grid-3x3" : l.id === "soft" ? "lucide:cloud" : l.id === "graphite" ? "lucide:layers" : "lucide:sparkles",
    selected: previewLook.value === l.id,
    onSelect: () => (previewLook.value = l.id),
  })),
)
</script>

<template>
  <LpDropdownMenu :items="items" title="Look" subtitle="Icons, motion and sounds" title-icon="lucide:brush" align="end" right-click-too>
    <template #trigger>
      <LpButton variant="ghost" size="sm" :aria-label="`Look: ${current.label}`" :title="`Look: ${current.label}`">
        <LpIcon name="lucide:brush" :size="16" />
        <span class="max-sm:hidden">{{ current.label }}</span>
      </LpButton>
    </template>
  </LpDropdownMenu>
</template>
