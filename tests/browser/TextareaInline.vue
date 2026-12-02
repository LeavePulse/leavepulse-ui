<script setup lang="ts">
import { ref } from "vue"
import { LpTextarea } from "../../src"

const text = ref("Hello world")
const files = ref<File[]>([])
const place = ref<"inline" | "inside">("inline")
</script>

<template>
  <div class="flex w-[28rem] flex-col gap-4 p-6">
    <LpTextarea v-model="text" v-model:files="files" attachments :attachments-place="place" accept="image/*" label="Report" :rows="3" />
    <p data-testid="text">{{ JSON.stringify(text) }}</p>
    <p data-testid="files">{{ files.map((f) => f.name).join(",") }}</p>
    <button type="button" data-testid="place" @click="place = place === 'inline' ? 'inside' : 'inline'">Switch place</button>
    <button type="button" data-testid="set" @click="text = `Set [${files[0]?.name ?? 'none'}] from outside`">Set text</button>
  </div>
</template>
