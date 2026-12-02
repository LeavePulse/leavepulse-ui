<script setup lang="ts">
import { ref } from "vue"
import { LpInput, LpTextarea } from "../../src"

const title = ref("")
const body = ref("")
</script>

<template>
  <main class="flex w-96 flex-col gap-4 p-6">
    <LpInput v-model="title" aria-label="Title" draft-key="draft-bits:title" />
    <LpTextarea v-model="body" aria-label="Body" draft-key="draft-bits:body" />
    <button type="button" @click="body = ''">Send</button>
  </main>
</template>
