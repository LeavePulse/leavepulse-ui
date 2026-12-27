<script setup lang="ts">
import { ref } from "vue"
import { LpDynamicIsland, LpRangeSlider, LpSlider } from "../../src"

const pill = ref(20)
const rubber = ref(50)
const wake = ref(0)
const bend = ref(0.5)
const range = ref<[number, number]>([20, 80])
const place = ref(30)
const told = ref("")
const held = ref(60)
const up = ref(40)
const PARTS = [{ value: 0, label: "Intro" }, { value: 60, label: "Middle" }]
const view = ref<string | null>(null)
const tone = ref<"black" | "white">("black")
</script>

<template>
  <div class="flex w-[420px] flex-col gap-10 p-10 pt-16">
    <button type="button" data-testid="before">before</button>
    <LpSlider v-model="pill" value-pill :lag="100" aria-label="Pill" data-testid="pill" />
    <LpSlider v-model="rubber" rubber aria-label="Rubber" data-testid="rubber" />
    <LpSlider v-model="wake" variant="wake" aria-label="Wake" data-testid="wake" />
    <p data-testid="wake-value">{{ wake }}</p>
    <LpSlider v-model="bend" variant="field" label="Bend" :min="0" :max="1" :step="0.01" data-testid="field" />
    <LpRangeSlider v-model="range" value-pill rubber :aria-labels="['Low', 'High']" data-testid="range" />
    <LpSlider v-model="place" variant="seek" :max="120" :step="5" :page-step="30" :marks="PARTS" :buffered="[[0, 40], [60, 90]]" aria-label="Place" data-testid="seek" @change="(v) => (told += `${Math.round(v)} `)" @hold="(on) => (told += on ? '[' : ']')" />
    <p data-testid="told">{{ told }}</p>
    <button type="button" @click="place = 110">Jump</button>
    <LpSlider v-model="held" variant="seek" :max="120" commit-on-release aria-label="Held" data-testid="held" />
    <p data-testid="held-value">{{ held }}</p>
    <LpSlider v-model="up" orientation="vertical" aria-label="Up" data-testid="up" />
    <LpDynamicIsland :view="view" :tone="tone" :bounce="40" data-testid="island">
      <template #card><div class="h-24 w-64 p-3 text-sm">Card view</div></template>
    </LpDynamicIsland>
    <div class="flex gap-2">
      <button type="button" @click="view = 'card'">Card</button>
      <button type="button" @click="view = null">Bare</button>
      <button type="button" @click="tone = tone === 'black' ? 'white' : 'black'">Tone</button>
    </div>
  </div>
</template>
