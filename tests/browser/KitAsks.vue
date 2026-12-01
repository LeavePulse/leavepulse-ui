<script setup lang="ts">
import { ref } from "vue"
import { LpButton, LpCodeDisplay, LpSwitch, usePolling } from "../../src"

const on = ref(false)
const errors = ref(0)
const allow = ref(false)
const bought = ref(0)
const fail = ref(true)
const poll = usePolling(async () => {
  if (fail.value) throw new Error("down")
  return "ok"
}, { interval: 60_000 })
const retried = ref("")
async function retry() {
  try {
    await poll.refresh({ throw: true })
    retried.value = "ok"
  } catch (e) {
    retried.value = `threw ${(e as Error).message}`
  }
}
</script>

<template>
  <div class="flex flex-col items-start gap-4 p-6">
    <label><input v-model="allow" type="checkbox" data-testid="allow" /> allow</label>
    <LpSwitch v-model="on" label="Beta" :action="() => (allow ? undefined : false)" @error="errors++" />
    <p data-testid="switch">{{ on }} {{ errors }}</p>
    <LpCodeDisplay code="482913" label="Pairing code" hint="Type it on the device" />
    <button type="button" data-testid="retry" @click="retry">retry</button>
    <button type="button" data-testid="heal" @click="fail = false">heal</button>
    <p data-testid="retried">{{ retried }}</p>
    <LpButton confirm="again" confirm-label="Buy for 350?" @click="bought++">Buy</LpButton>
    <p data-testid="bought">{{ bought }}</p>
  </div>
</template>
