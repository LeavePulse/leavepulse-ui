<script setup lang="ts">
import { ref } from "vue"

import { LpModal } from "../../src"

const open = ref(true)
const short = ref(false)
const fill = new URLSearchParams(location.search).has("fill")
</script>

<template>
  <LpModal v-model:open="open" title="Two steps" :fill-body="fill">
    <div class="flex flex-col gap-3" :class="fill ? 'min-h-0 flex-1 overflow-y-auto' : ''">
      <button type="button" @click="short = !short">Next</button>
      <p v-for="n in short ? 3 : 16" :key="n">Line {{ n }}</p>
    </div>
  </LpModal>
</template>
