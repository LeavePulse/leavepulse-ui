<script setup lang="ts">
import { LpButton, LpToaster, useToast } from "../../src"

const toast = useToast()
// The old tests read the plain newest-first order; ?order=urgent the default one.
const order = new URLSearchParams(location.search).get("order") === "urgent" ? undefined : "newest"
function calmFlood() {
  toast.error("Deploy failed", { duration: 60_000 })
  for (let i = 1; i <= 5; i++) toast.info(`Vasya read your mail ${i}`, { duration: 60_000 })
}
let n = 0
function burst() {
  toast.error("Payment declined", { title: "Try another card", duration: 60_000 })
  toast.success(`Saved draft ${++n}`, { duration: 60_000 })
  toast.info("Sync finished", { title: "Library", duration: 60_000 })
  toast.warning("Disk at 91%", { duration: 60_000 })
}
</script>

<template>
  <div class="p-6">
    <LpButton data-testid="burst" @click="burst">Toast</LpButton>
    <LpButton data-testid="flood" @click="calmFlood">Flood</LpButton>
    <LpToaster layout="stack" :stack-order="order" />
  </div>
</template>
