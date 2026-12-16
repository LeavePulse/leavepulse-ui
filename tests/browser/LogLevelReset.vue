<script setup lang="ts">
import { LpLogViewer, type LogLine } from "../../src"

/* A busy console of info lines; the level remembered under `persist` is set by the test before load. */
const lines: LogLine[] = Array.from({ length: 30 }, (_, i) => ({ id: i, level: "info", message: `Server tick ${i}` }))
</script>

<template>
  <div class="bg-surface p-4 text-ink">
    <LpLogViewer data-test="log" :lines="lines" toolbar persist="reset-test" height="320px" />
  </div>
</template>
