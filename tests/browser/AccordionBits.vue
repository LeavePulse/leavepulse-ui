<script setup lang="ts">
import { ref } from "vue"
import { LpImageAccordion } from "../../src"

const pic = (hue: number) => `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='40' height='60'><rect width='40' height='60' fill='hsl(${hue},60%,50%)'/></svg>`
const items = [0, 60, 120, 200, 280].map((h, i) => ({ src: pic(h), alt: `World ${i + 1}`, caption: `World ${i + 1}` }))
const picked = ref<number | null>(null)
</script>

<template>
  <div class="p-6">
    <button type="button" data-testid="before">before</button>
    <LpImageAccordion v-model="picked" :items="items" class="h-60 w-[400px]" />
    <p data-testid="picked">{{ picked }}</p>
  </div>
</template>
