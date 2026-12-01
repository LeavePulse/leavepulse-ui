<script setup lang="ts">
import { ref } from "vue"
import { LpCheckbox, LpCopyButton, LpDropzone, LpUploadList, useUploadQueue } from "../../src"

const ticked = ref(false)
const mixed = ref(true)
const mixedValue = ref(false)
const rejected = ref(0)

const queue = useUploadQueue({
  concurrency: 2,
  upload: (file, { signal, progress }) =>
    new Promise((resolve, reject) => {
      let step = 0
      const timer = setInterval(() => {
        step++
        progress((file.size / 4) * step)
        if (step === 4) {
          clearInterval(timer)
          resolve("ok")
        }
      }, 80)
      signal.addEventListener("abort", () => (clearInterval(timer), reject(new Error("aborted"))))
    }),
})
</script>

<template>
  <div class="flex w-96 flex-col gap-4 p-6">
    <LpCheckbox v-model="ticked" label="Remember me" />
    <LpCheckbox v-model="mixedValue" v-model:indeterminate="mixed" label="Select all" />
    <div data-testid="field" class="flex items-center gap-2 rounded-control border border-line bg-surface-soft px-3 py-2 text-sm">
      <span class="min-w-0 flex-1 truncate font-mono">play.leavepulse.net</span>
      <LpCopyButton value="play.leavepulse.net" sheen />
    </div>
    <LpDropzone multiple :max-bytes="1000" title="Drop files" @files="queue.add" @rejected="rejected++" />
    <p data-testid="rejected">{{ rejected }}</p>
    <LpUploadList :items="queue.items" @cancel="queue.cancel" @retry="queue.retry" @remove="queue.remove" />
  </div>
</template>
