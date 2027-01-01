<script setup lang="ts">
import { nextTick, ref } from "vue"
import { LpNumberFlow } from "../../src"

// Driven by the test: a run of values a few milliseconds apart needs the page's own clock.
const value = ref(80)
const shown = ref(true)
const size = ref("")
const home = ref<"a" | "b">("a")
const sizes = ["font: 700 30px/1.25 sans-serif", "font: 600 22px/1.3 sans-serif", "font: 500 15px/1.5 sans-serif", "font: 700 17.6px/1.15 monospace", "font: 700 40px/1 sans-serif"]
Object.assign(window, {
  flow: {
    async set(v: number) { value.value = v; await nextTick() },
    async show(v: boolean) { shown.value = v; await nextTick() },
    async size(v: string) { size.value = v; await nextTick() },
    async move(v: "a" | "b") { home.value = v; await nextTick() },
  },
})
</script>

<template>
  <div class="grid gap-4 p-4">
    <div id="a" /><div id="b" />
    <div v-for="(font, i) in sizes" v-show="shown" :key="i" :data-testid="`flow-${i}`" :style="[font, size ? { fontSize: size } : {}]">
      <LpNumberFlow :value="value" :animate-on-mount="false" /> online
    </div>
    <div data-testid="flow-grouped" style="font: 700 22px/1.3 sans-serif"><LpNumberFlow :value="value" grouped :decimals="1" :animate-on-mount="false" /></div>
    <div data-testid="flow-up" style="font: 700 22px/1.3 sans-serif"><LpNumberFlow :value="value" trend="up" /></div>
    <Teleport :to="`#${home}`" defer><div data-testid="flow-moved" style="font: 700 22px/1.3 sans-serif"><LpNumberFlow :value="value" :animate-on-mount="false" /></div></Teleport>
  </div>
</template>
