<script setup lang="ts">
import { ref } from "vue"
import { LpActionFan, LpCard } from "../../src"

const picked = ref("")
const actions = [
  { id: "start", label: "Start", icon: "lucide:play", onSelect: () => (picked.value = "start") },
  { id: "console", label: "Console", icon: "lucide:terminal", onSelect: () => (picked.value = "console") },
  { id: "stop", label: "Stop", icon: "lucide:square", danger: true, onSelect: () => (picked.value = "stop") },
]
</script>

<template>
  <div class="flex flex-col items-start gap-24 p-24">
    <button type="button" data-testid="before">before</button>
    <div data-testid="host" class="relative h-32 w-64 rounded-card border border-line bg-surface-raised p-4">
      <p>Survival node</p>
      <LpActionFan :actions="actions" />
    </div>
    <LpCard data-testid="card" class="w-64" :actions="actions">A card with actions</LpCard>
    <p data-testid="picked">{{ picked }}</p>
  </div>
</template>
