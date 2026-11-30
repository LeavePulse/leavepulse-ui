<script setup lang="ts">
import { ref } from "vue"
import { LpChecklist, LpPullToRefresh, LpSwipeDeck } from "../../src"

const cards = ["Alpha", "Beta", "Gamma"]
const decided = ref<string[]>([])
const refreshed = ref(0)
const reload = () => new Promise<void>((done) => setTimeout(() => { refreshed.value++; done() }, 200))
const steps = [
  { id: "a", label: "Create a server" },
  { id: "b", label: "Connect a domain", href: "#domains" },
  { id: "c", label: "First deploy", auto: true },
]
const doneSteps = ref<string[]>(["c"])
const completed = ref(0)
</script>

<template>
  <div class="flex flex-col items-start gap-6 p-6">
    <LpSwipeDeck :items="cards" :item-label="(c) => c" class="w-72" @swipe="(c, d) => decided.push(`${c}:${d}`)">
      <template #default="{ item }"><div class="grid h-40 place-items-center text-lg">{{ item }}</div></template>
    </LpSwipeDeck>
    <p data-testid="decided">{{ decided.join(",") }}</p>
    <LpPullToRefresh :refresh="reload" class="h-48 w-72 rounded-card border border-line" data-testid="ptr">
      <p v-for="n in 20" :key="n" class="px-3 py-1 text-sm">Row {{ n }}</p>
    </LpPullToRefresh>
    <p data-testid="refreshed">{{ refreshed }}</p>
    <LpChecklist v-model="doneSteps" :items="steps" title="Get started" class="w-80" @complete="completed++" />
    <p data-testid="completed">{{ completed }}</p>
  </div>
</template>
