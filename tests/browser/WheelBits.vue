<script setup lang="ts">
import { ref } from "vue"
import { LpChart, LpColorPicker, LpImageCompare, LpRangeSlider, LpSlider, LpSwipeDeck, LpTimeField, LpVideoPlayer, type ChartRange } from "../../src"
import sample from "../../preview/assets/video-backdrop-sample.webm"

const one = ref(50)
const oneChanges = ref(0)
const range = ref<[number, number]>([20, 80])
const time = ref("09:30")
const split = ref(0.5)
const cards = ["Alpha", "Beta", "Gamma"]
const done = ref(0)
const swiped = ref<string[]>([])
const color = ref("#800000")
const COUNT = 200
const chartLabels = Array.from({ length: COUNT }, (_, i) => `t${i}`)
const chartSeries = [{ name: "Load", data: Array.from({ length: COUNT }, (_, i) => Math.sin(i / 10) * 10) }]
const chartWindow = ref<ChartRange | null>({ start: 50, end: 99 })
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
    <section data-testid="video" class="w-[400px]">
      <LpVideoPlayer :src="sample" title="Clip" :remember="false" />
    </section>
    <section data-testid="color">
      <LpColorPicker v-model="color" alpha format="hsl" aria-label="Colour" />
      <p data-testid="color-value">{{ color }}</p>
    </section>
    <section data-testid="chart" class="w-[400px]">
      <LpChart v-model:range="chartWindow" :series="chartSeries" :labels="chartLabels" :animate="false" range-selector zoomable />
      <p data-testid="chart-range">{{ chartWindow ? `${chartWindow.start}-${chartWindow.end}` : "all" }}</p>
    </section>
    <div class="h-[2000px]" />
  </div>
</template>
