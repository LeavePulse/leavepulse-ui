<script setup lang="ts">
import { ref } from "vue"
import { LpLogViewer, type LogLine } from "../../src"

const trace = [
  "java.lang.IllegalStateException: no session",
  "\tat com.acme.Session.get(Session.java:41)",
  "\tat com.acme.Api.handle(Api.java:12)",
  "Caused by: java.io.IOException: socket closed",
  "\tat com.acme.Io.read(Io.java:7)",
  "\t... 12 more",
]
const lines: LogLine[] = [
  { time: 1000, level: "info", message: "server started" },
  { time: 2000, level: "error", message: "request failed" },
  ...trace.map((message) => ({ time: 2000, message })),
  { time: 3000, level: "info", message: "next request" },
]
// Over the virtual window's threshold: rows keep one height there.
const many: LogLine[] = [...Array.from({ length: 250 }, (_, i) => ({ message: `tick ${i}` })), { message: "crash" }, ...trace.map((message) => ({ message }))]
// A stream with a hole in it, a re-read range overlapping what was shown, and the user's own command.
const stream = ref<LogLine[]>([
  { seq: 0, message: "boot" },
  { seq: 10, origin: "input", message: "say hello" },
  { seq: 20, message: "[Server] hello" },
  { seq: 30, gap: { bytes: 12_288 }, message: "" },
  { seq: 90, message: "after the gap" },
])
const asked = ref("")
function load(index: number) {
  asked.value = String(index)
  const at = stream.value.findIndex((line: LogLine) => line.gap)
  // The app hands back the range, overlapping a line already shown (seq 90).
  stream.value.splice(at, 1, { seq: 40, message: "skipped one" }, { seq: 60, message: "skipped two" }, { seq: 90, message: "after the gap" })
}
</script>

<template>
  <main class="flex flex-col gap-6 p-6">
    <LpLogViewer data-testid="small" :lines="lines" toolbar :tail="false" />
    <LpLogViewer data-testid="raw" :lines="lines" :join-traces="false" :tail="false" height="8rem" />
    <LpLogViewer data-testid="stream" :lines="stream" toolbar tools :tail="false" height="10rem" @gap-load="load($event.index)" />
    <output data-testid="asked">{{ asked }}</output>
    <LpLogViewer data-testid="mixed" :lines="[{ time: 1000, message: 'with a time' }, { message: 'plain stderr' }]" :tail="false" height="5rem" />
    <LpLogViewer data-testid="many" :lines="many" height="10rem" />
  </main>
</template>
