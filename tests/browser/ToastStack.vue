<script setup lang="ts">
import { LpButton, LpToaster, useToast } from "../../src"

const toast = useToast()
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
    <LpToaster layout="stack" />
  </div>
</template>
