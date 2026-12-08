<script setup lang="ts">
import { ref } from "vue"
import { LpModalNav } from "../../src"

const open = ref(true)
const tab = ref("one")
const items = [
  { id: "one", label: "First section" },
  { id: "two", label: "Second section" },
]
</script>

<template>
  <LpModalNav v-model:open="open" v-model="tab" title="Wide card" size="3xl" :items="items">
    <p class="h-40">A dialog as wide as it may get, with its section list beside it.</p>
  </LpModalNav>
</template>
