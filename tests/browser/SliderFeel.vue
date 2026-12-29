<script setup lang="ts">
import { ref } from "vue"
import { LpAppShell, LpRangeSlider, LpSlider, LpWaveform } from "../../src"

const value = ref(20)
const range = ref<[number, number]>([20, 60])
const at = ref(10)
const levels = Array.from({ length: 200 }, (_, i) => 60 + ((i * 37) % 190))
function jump(to: number) {
  value.value = to
  range.value = [to / 2, to]
  at.value = to
}
</script>

<template>
  <LpAppShell :items="[]" back-to-top title="Feel">
    <div class="grid max-w-md gap-8">
      <div class="flex gap-4"><button data-testid="far" @click="jump(90)">Far</button><button data-testid="near" @click="jump(20)">Near</button></div>
      <LpSlider v-model="value" data-testid="rail" aria-label="Rail" />
      <LpSlider v-model="value" data-testid="seek" variant="seek" aria-label="Seek" />
      <LpSlider v-model="value" data-testid="field" variant="field" label="Field" />
      <LpSlider v-model="value" data-testid="up" orientation="vertical" aria-label="Up" />
      <LpRangeSlider v-model="range" data-testid="range" :aria-labels="['From', 'To']" />
      <LpSlider v-model="value" data-testid="rtl" dir="rtl" aria-label="Rtl" />
      <LpWaveform v-model:progress="at" data-testid="wave" :levels="levels" :step-ms="500" :duration="100" />
    </div>
    <div class="h-[3000px]" />
  </LpAppShell>
</template>
