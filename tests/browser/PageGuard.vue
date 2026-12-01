<script setup lang="ts">
import { ref } from "vue"
import { LpConfirmHost, usePageGuard } from "../../src"

/* A stand-in for vue-router: what the guard needs is beforeEach. */
const guards: ((to: unknown, from: unknown) => unknown)[] = []
const router = {
  beforeEach(fn: (to: unknown, from: unknown) => unknown) {
    guards.push(fn)
    return () => guards.splice(guards.indexOf(fn), 1)
  },
}
const dirty = ref(false)
const outcome = ref("")
async function navigate() {
  outcome.value = "asking"
  for (const g of guards) if ((await g({}, {})) === false) return (outcome.value = "stayed")
  outcome.value = "left"
}
usePageGuard(() => dirty.value, { router })
</script>

<template>
  <div class="flex flex-col items-start gap-3 p-6">
    <label><input v-model="dirty" type="checkbox" data-testid="dirty" /> dirty</label>
    <button type="button" data-testid="go" @click="navigate">Go elsewhere</button>
    <p data-testid="outcome">{{ outcome }}</p>
    <LpConfirmHost />
  </div>
</template>
