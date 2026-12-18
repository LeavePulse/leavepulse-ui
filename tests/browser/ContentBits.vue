<script setup lang="ts">
import { ref } from "vue"
import { LpCarousel, LpRating, LpSignaturePad, type SignatureStroke } from "../../src"

const slide = ref(0)
const step = ref(0)
const limit = ref(1)
const limited = new URLSearchParams(location.search).has("limit")
const items = ["One", "Two", "Three", "Four", "Five"]
const score = ref(0)
const half = ref(0)
const signature = ref("")
const strokes = ref<SignatureStroke[]>([])
</script>

<template>
  <div class="flex w-[32rem] flex-col gap-6 p-6">
    <LpCarousel v-model="slide" :items="items" :per-view="2" label="Numbers">
      <template #default="{ item }"><div class="grid h-24 place-items-center rounded-card bg-surface-raised">{{ item }}</div></template>
    </LpCarousel>
    <p data-testid="slide">{{ slide }}</p>
    <template v-if="limited">
    <LpCarousel v-model="step" :items="items" :limit="limit" label="Steps">
      <template #default="{ item }"><div class="grid h-24 place-items-center rounded-card bg-surface-raised">{{ item }}</div></template>
    </LpCarousel>
    <p data-testid="step">{{ step }}</p>
    <div class="flex gap-2">
      <button data-testid="limit-up" @click="limit++">Unlock</button>
      <button data-testid="limit-down" @click="limit = 0">Lock</button>
    </div>
    </template>
    <LpRating v-model="score" :texts="['Awful', 'Bad', 'Fine', 'Good', 'Great']" label="Score" />
    <p data-testid="score">{{ score }}</p>
    <LpRating v-model="half" half label="Half" />
    <p data-testid="half">{{ half }}</p>
    <LpRating :model-value="3.5" readonly />
    <LpSignaturePad v-model="signature" v-model:strokes="strokes" :height="140" />
    <p data-testid="signed">{{ signature ? "yes" : "no" }}:{{ strokes.length }}</p>
    <img v-if="signature" :src="signature" alt="" data-testid="signature-img" class="hidden" />
  </div>
</template>
