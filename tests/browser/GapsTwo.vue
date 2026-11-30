<script setup lang="ts">
import { ref } from "vue"
import { LpButton, useDocumentTitle, useOnline, usePolling, vBusy } from "../../src"
import PollChild from "./PollChild.vue"

let calls = 0
const ok = () => new Promise((r) => setTimeout(r, 50))
const bad = () => new Promise((_, reject) => setTimeout(() => reject(new Error("nope")), 50))
const errors = ref(0)
const child = ref(true)
const busy = ref(false)
const poll = usePolling(async () => ++calls, { interval: 200 })
const online = useOnline()
useDocumentTitle("Console", () => (poll.data.value && poll.data.value > 2 ? 3 : 0))
</script>

<template>
  <div class="flex flex-col items-start gap-6 p-6">
    <LpButton :action="ok">Save</LpButton>
    <LpButton :action="bad" @error="errors++">Break</LpButton>
    <p data-testid="errors">{{ errors }}</p>

    <div v-busy="busy" class="w-64 rounded-card border border-line p-4" data-testid="region">
      <button type="button">Inside</button>
    </div>
    <LpButton :feedback="false" @click="busy = !busy">Toggle busy</LpButton>

    <p data-testid="polls">{{ poll.data.value }}</p>
    <LpButton :feedback="false" @click="poll.pause()">Pause</LpButton>
    <p data-testid="online">{{ online }}</p>
    <PollChild v-if="child" />
    <LpButton :feedback="false" @click="child = false">Unmount poller</LpButton>
  </div>
</template>
