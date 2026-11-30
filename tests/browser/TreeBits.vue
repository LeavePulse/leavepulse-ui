<script setup lang="ts">
import { ref } from "vue"
import { LpFormField, LpTreeSelect, type TreeSelectNode } from "../../src"

const items: TreeSelectNode[] = [
  { value: "eu", label: "Europe", children: [{ value: "fra", label: "Frankfurt" }, { value: "waw", label: "Warsaw" }] },
  { value: "us", label: "Americas", children: [{ value: "nyc", label: "New York" }, { value: "dal", label: "Dallas", disabled: true }] },
]
const node = ref<string>()
const many = ref<string[]>([])
</script>

<template>
  <div class="flex w-72 flex-col gap-4 p-6">
    <LpTreeSelect v-model="node" :items="items" aria-label="Region" />
    <p data-testid="node">{{ node }}</p>
    <LpTreeSelect v-model="many" :items="items" multiple aria-label="Regions" />
    <p data-testid="many">{{ many.join(",") }}</p>
    <LpFormField label="Home node" error="Pick a node"><LpTreeSelect :items="items" /></LpFormField>
  </div>
</template>
