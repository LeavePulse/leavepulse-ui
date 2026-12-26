<script setup lang="ts">
import { ref } from "vue"
import { LpActionBar, LpObjectRow } from "../../src"

const rows = ref(["Alpha", "Beta"])
const one = ref(false)
const three = [{ label: "Never offer", variant: "ghost" as const }, { label: "Not now", variant: "ghost" as const }, { label: "Show me", icon: "lucide:sparkles" }]
</script>

<template>
  <div class="flex flex-col gap-4 bg-surface p-4 text-ink">
    <button data-test="one" @click="one = !one">toggle</button>
    <button data-test="add" @click="rows.unshift('Gamma')">add</button>
    <TransitionGroup tag="div" data-test="rows" enter-active-class="row-entering duration-1000 transition-opacity" enter-from-class="opacity-0">
      <LpObjectRow v-for="row in rows" :key="row" :title="row" />
    </TransitionGroup>
    <LpActionBar
      title="First time here: Events and schedule?"
      description="A minute-long tour of what this page can do."
      icon="lucide:compass"
      :actions="one ? three.slice(2) : three"
    />
  </div>
</template>
