<script setup lang="ts">
import { ref } from "vue"
import { LpCategoryBar, LpChart, LpInput } from "../../src"

/*
 * One prop per kind of switch: a block that folds (the category bar's labels),
 * an inline piece that folds sideways (the input's counter) and SVG content
 * that fades (the chart's grid). Each starts shown and a button flips it.
 */
const labels = ref(true)
const counter = ref(true)
const grid = ref(true)
const text = ref("hello")
</script>

<template>
  <main class="flex w-[32rem] flex-col gap-6 p-6">
    <button type="button" data-test="flip-labels" @click="labels = !labels">Labels</button>
    <button type="button" data-test="flip-counter" @click="counter = !counter">Counter</button>
    <button type="button" data-test="flip-grid" @click="grid = !grid">Grid</button>

    <section data-test="category">
      <LpCategoryBar
        :value="40"
        :bands="[{ to: 30, tone: 'success' }, { to: 70, tone: 'warning' }, { to: 100, tone: 'danger' }]"
        label="Load"
        :show-labels="labels"
      />
    </section>

    <section data-test="input">
      <LpInput v-model="text" aria-label="Name" :maxlength="40" :counter="counter" />
    </section>

    <section data-test="chart">
      <LpChart
        type="line"
        :series="[{ name: 'Requests', data: [4, 8, 6, 9, 5] }]"
        :labels="['A', 'B', 'C', 'D', 'E']"
        :show-grid="grid"
        :animate="false"
      />
    </section>
  </main>
</template>
