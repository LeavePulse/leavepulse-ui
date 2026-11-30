<script setup lang="ts">
import { LpButton, LpUploadList, useUploadQueue } from "../../src"

/* A fake upload: 4 steps of 60 ms; a file named "bad…" fails, "slow…" never ends. */
const queue = useUploadQueue({
  concurrency: 2,
  upload: (file, { signal, progress }) =>
    new Promise((resolve, reject) => {
      let step = 0
      const timer = setInterval(() => {
        if (file.name.startsWith("slow")) return
        step++
        progress((file.size / 4) * step)
        if (file.name.startsWith("bad") && step === 2) {
          clearInterval(timer)
          reject(new Error("Disk full"))
        } else if (step === 4) {
          clearInterval(timer)
          resolve("ok")
        }
      }, 60)
      signal.addEventListener("abort", () => (clearInterval(timer), reject(new Error("aborted"))))
    }),
})
const files = () => [new File(["x".repeat(4000)], "world.zip"), new File(["x".repeat(2000)], "bad.jar"), new File(["x".repeat(1000)], "slow.dat")]
</script>

<template>
  <div class="flex w-96 flex-col gap-3 p-6">
    <LpButton :feedback="false" @click="queue.add(files())">Add files</LpButton>
    <LpUploadList :items="queue.items" @cancel="queue.cancel" @retry="queue.retry" @remove="queue.remove" />
  </div>
</template>
