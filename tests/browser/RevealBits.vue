<script setup lang="ts">
import { ref } from "vue"
import { LpRevealActions } from "../../src"

const ran = ref<string[]>([])
const actions = [
  { id: "open", label: "Open", icon: "lucide:maximize-2", onSelect: () => ran.value.push("open") },
  { id: "save", label: "Download", icon: "lucide:download", onSelect: () => ran.value.push("save") },
  { id: "drop", label: "Delete", icon: "lucide:trash-2", danger: true, onSelect: () => ran.value.push("drop") },
]
</script>

<template>
  <div class="flex flex-col gap-10 p-10">
    <button type="button" data-testid="before">Before</button>
    <LpRevealActions data-testid="hover" :actions="actions" menu-title="Valley" class="h-48 w-72">
      <div class="size-full bg-brand" />
    </LpRevealActions>
    <LpRevealActions data-testid="squeeze" :actions="actions" mode="squeeze" side="end" class="h-48 w-72">
      <div class="size-full bg-brand" />
    </LpRevealActions>
    <LpRevealActions data-testid="press" :actions="actions" trigger="press" side="auto-y" variant="buttons" class="h-48 w-72">
      <div class="size-full bg-brand" />
    </LpRevealActions>
    <p data-testid="ran">{{ ran.join(",") }}</p>
  </div>
</template>
