<script setup lang="ts">
import { onMounted, ref } from "vue"
import { LpTour } from "../../src"

const open = ref(false)
const moved = ref(false)
const tall = new URLSearchParams(location.search).has("tall")
const steps = tall
  ? [{ target: "#tall", side: "top" as const, title: "Tall section", text: "A long text that makes the card a few lines high, so it needs real room above or below. ".repeat(6) }]
  : [{ target: "#swapped", title: "Moving target", text: "Follows the element." }]

onMounted(() => {
  Object.assign(window, { swapTarget: () => (moved.value = true) })
})
</script>

<template>
  <main class="flex flex-col gap-4 p-6">
    <button type="button" class="self-start rounded border px-3 py-1" @click="open = true">Start tour</button>
    <div :style="{ height: moved ? '400px' : '40px' }" />
    <button id="swapped" :key="moved ? 'after' : 'before'" type="button" class="self-start rounded border px-3 py-1">{{ moved ? "After" : "Before" }}</button>
    <section v-if="tall" id="tall" class="h-[3000px] rounded border" />
    <LpTour v-model:open="open" :steps="steps" />
  </main>
</template>
