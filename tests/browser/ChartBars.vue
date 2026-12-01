<script setup lang="ts">
import { ref } from "vue"
import { LpChart } from "../../src"

/*
 * Both periods top out at 100, so the axis stays put across the switch and a
 * column's height changes only when its own turn in the ripple comes.
 */
const periods = {
  day: {
    labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    series: [
      { name: "Compute", data: [50, 40, 30, 20, 10, 30, 60] },
      { name: "Storage", data: [50, 20, 20, 20, 20, 20, 40] },
    ],
  },
  week: {
    labels: ["W1", "W2", "W3", "W4", "W5", "W6", "W7"],
    series: [
      { name: "Compute", data: [20, 30, 40, 50, 60, 30, 40] },
      { name: "Storage", data: [20, 30, 40, 30, 20, 20, 60] },
    ],
  },
}
const period = ref<"day" | "week">("day")
const late = ref(false)
</script>

<template>
  <main class="flex w-[40rem] flex-col gap-6 p-6">
    <button type="button" @click="period = period === 'day' ? 'week' : 'day'">Switch period</button>
    <button type="button" @click="late = !late">Show late chart</button>
    <section data-test="stacked">
      <LpChart
        type="bar"
        stacked
        title="Spend"
        :series="periods[period].series"
        :labels="periods[period].labels"
        :y-ticks="4"
        :height="200"
      />
    </section>
    <section v-if="late" data-test="late">
      <LpChart type="bar" stacked :series="periods.day.series" :labels="periods.day.labels" :height="200" />
    </section>
  </main>
</template>
