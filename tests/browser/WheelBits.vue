<script setup lang="ts">
import { ref } from "vue"
import { LpImageCompare, LpRangeSlider, LpSlider, LpSwipeDeck, LpTimeField } from "../../src"

const one = ref(50)
const oneChanges = ref(0)
const range = ref<[number, number]>([20, 80])
const time = ref("09:30")
const split = ref(0.5)
const cards = ["Alpha", "Beta", "Gamma"]
const done = ref(0)
const swiped = ref<string[]>([])
</script>

<template>
  <div class="flex w-[420px] flex-col gap-8 p-6">
    <section data-testid="one">
      <LpSlider v-model="one" :step="5" aria-label="One" @change="oneChanges++" />
      <p data-testid="one-value">{{ one }}</p>
      <p data-testid="one-changes">{{ oneChanges }}</p>
    </section>
    <section data-testid="range">
      <LpRangeSlider v-model="range" :step="5" :min-gap="10" :aria-labels="['From', 'To']" />
      <p data-testid="range-value">{{ range.join("-") }}</p>
    </section>
    <section data-testid="wake">
      <LpSlider v-model="one" variant="wake" value-pill :step="5" aria-label="Wake" />
    </section>
    <section data-testid="time">
      <LpTimeField v-model="time" />
      <p data-testid="time-value">{{ time }}</p>
    </section>
    <section data-testid="time-inverted">
      <LpTimeField v-model="time" invert-wheel-change />
    </section>
    <section data-testid="time-off">
      <LpTimeField v-model="time" disable-wheel-change />
    </section>
    <LpImageCompare v-model="split" class="h-40 w-[400px]" data-testid="compare" />
    <p data-testid="split-value">{{ split.toFixed(2) }}</p>
    <LpSwipeDeck v-model="done" :items="cards" @swipe="(item, dir) => swiped.push(`${item}:${dir}`)">
      <template #default="{ item }"><div class="h-32 p-4">{{ item }}</div></template>
    </LpSwipeDeck>
    <p data-testid="swiped">{{ swiped.join(",") }}</p>
    <div class="h-[2000px]" />
  </div>
</template>
