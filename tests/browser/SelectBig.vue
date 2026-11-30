<script setup lang="ts">
import { ref } from "vue"
import { LpSelect, type SelectOption } from "../../src"

const region = ref<string>()
const regions: SelectOption[] = [
  { value: "fra", label: "Frankfurt", group: "Europe" },
  { value: "ams", label: "Amsterdam", group: "Europe" },
  { value: "nyc", label: "New York", group: "Americas" },
  { value: "waw", label: "Warsaw", group: "Europe" },
]
const player = ref<string>()
const calls = ref<string[]>([])
async function findPlayers(query: string, signal: AbortSignal): Promise<SelectOption[]> {
  calls.value.push(query)
  await new Promise((r, reject) => {
    const t = setTimeout(r, 120)
    signal.addEventListener("abort", () => (clearTimeout(t), reject(new DOMException("aborted", "AbortError"))))
  })
  const all = ["Notch", "Jeb", "Dinnerbone", "Grumm", "Mia", "Kai"]
  return all.filter((n) => n.toLowerCase().includes(query.toLowerCase())).map((n) => ({ value: n.toLowerCase(), label: n }))
}
const item = ref<number>()
const items: SelectOption<number>[] = Array.from({ length: 5000 }, (_, i) => ({ value: i, label: `Item ${i}` }))
</script>

<template>
  <div class="flex w-72 flex-col gap-4 p-6">
    <LpSelect v-model="region" :options="regions" aria-label="Region" />
    <LpSelect v-model="player" :options="[]" :load="findPlayers" :load-delay="50" aria-label="Player" />
    <p data-testid="calls">{{ calls.join("|") }}</p>
    <p data-testid="player">{{ player }}</p>
    <LpSelect v-model="item" :options="items" searchable aria-label="Item" />
    <p data-testid="item">{{ item }}</p>
  </div>
</template>
