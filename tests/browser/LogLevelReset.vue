<script setup lang="ts">
import { ref } from "vue"
import { LpLogViewer, type LogLine } from "../../src"

/* A busy console of info lines; the level remembered under `persist` is set by the test before load. */
const lines: LogLine[] = Array.from({ length: 30 }, (_, i) => ({ id: i, level: "info", message: `Server tick ${i}` }))
const short = ref<LogLine[]>([{ level: "info", message: "Started" }, { level: "error", message: "Port taken" }])
Object.assign(window, { short })
</script>

<template>
  <div class="bg-surface p-4 text-ink">
    <LpLogViewer data-test="log" :lines="lines" toolbar persist="reset-test" height="320px" />
    <LpLogViewer data-test="short" :lines="short" toolbar tail max-height="200px" :labels="{ error: 'Broken' }" />
  </div>
</template>
