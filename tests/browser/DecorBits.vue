<script setup lang="ts">
import { ref } from "vue"
import { confetti, LpButton, LpProgressiveBlur } from "../../src"

const flew = ref("")
function party(event: MouseEvent) {
  flew.value = String(confetti({ from: event.currentTarget as Element, count: 40 }))
}
</script>

<template>
  <div class="flex flex-col items-start gap-6 p-6">
    <LpButton @click="party">Celebrate</LpButton>
    <p data-testid="flew">{{ flew }}</p>
    <div class="relative h-40 w-72 overflow-auto rounded-card border border-line" data-testid="scroller">
      <p v-for="n in 20" :key="n" class="px-3 py-1 text-sm">Line {{ n }}</p>
      <LpProgressiveBlur side="bottom" size="4rem" class="sticky" />
    </div>
  </div>
</template>
