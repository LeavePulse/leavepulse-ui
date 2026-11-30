<script setup lang="ts">
import { usePolling } from "../../src"

/* Each run takes 150 ms; the count lives on window so it outlives this component. */
const w = window as unknown as { __polls: number }
w.__polls = w.__polls ?? 0
usePolling(() => new Promise((r) => setTimeout(() => r(++w.__polls), 150)), { interval: 100 })
</script>

<template><p>polling</p></template>
