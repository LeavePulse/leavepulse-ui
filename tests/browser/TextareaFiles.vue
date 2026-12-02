<script setup lang="ts">
import { ref } from "vue"
import { LpTextarea } from "../../src"

const text = ref("")
const files = ref<File[]>([])
const rejected = ref<string[]>([])
const insideFiles = ref<File[]>([])
</script>

<template>
  <div class="flex w-[28rem] flex-col gap-4 p-6">
    <button type="button" data-testid="before">Before</button>
    <LpTextarea
      v-model="text"
      v-model:files="files"
      attachments
      accept="image/*,.txt"
      aria-label="Note"
      @rejected="(r) => rejected.push(...r.map((x) => `${x.file.name}:${x.cause}`))"
    />
    <LpTextarea v-model:files="insideFiles" attachments attachments-place="inside" aria-label="Inside" data-testid="inside" />
    <p data-testid="files">{{ files.map((f) => f.name).join(",") }}</p>
    <p data-testid="rejected">{{ rejected.join(",") }}</p>
  </div>
</template>
