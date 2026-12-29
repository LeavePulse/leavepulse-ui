<script setup lang="ts">
import { nextTick, ref } from "vue"
import { LpLogViewer, parseAnsi, type LogLine } from "../../src"

const lines = ref<LogLine[]>([
  { time: 1000, level: "info", source: "api", message: "job 41 failed" },
  // A console line coloured with ANSI codes, as a server sends it.
  (() => {
    const { text, runs } = parseAnsi("\x1b[32mconnected\x1b[0m")
    return { time: 2000, level: "info", source: "db", message: text, runs } as LogLine
  })(),
  { time: 3000, level: "info", source: "api", message: "job 42 failed" },
  { time: 4000, level: "error", source: "api", message: '{"user":{"id":7},"trace_id":"abc123"}' },
])
// A busy server: the same line several times within one of the badge's transitions.
async function repeat() {
  for (let i = 0; i < 5; i++) {
    lines.value = [...lines.value, { time: 5000 + i, level: "info", source: "api", message: `job ${50 + i} failed` }]
    await nextTick()
  }
}
const viewer = ref<InstanceType<typeof LpLogViewer> | null>(null)
const picked = ref("")
const id = ref("")
const selection = ref<[number, number] | null>(null)
const narrow = ref(false)
const copied = ref("")
const folded = ref(false)
</script>

<template>
  <main class="p-6">
    <button @click="narrow = !narrow">Toggle range</button>
    <button @click="folded = true">Fold tools</button>
    <button @click="repeat">Repeat</button>
    <button @click="viewer?.jumpToTime(3100)">Jump</button>
    <output aria-label="Picked">{{ picked }}</output>
    <output aria-label="Id">{{ id }}</output>
    <output aria-label="Selection">{{ selection?.join("-") }}</output>
    <output aria-label="Read">{{ viewer?.matchCount }}/{{ viewer?.currentMatch }}/{{ viewer?.patternFailed }}/{{ viewer?.presentSources.join(",") }}</output>
    <button @click="copied = viewer?.exportText() ?? ''">Text</button>
    <output aria-label="Text of the log">{{ copied }}</output>
    <LpLogViewer
      ref="viewer"
      v-model:selection="selection"
      :lines="lines"
      toolbar
      :tools="folded ? { bar: ['copy'], more: ['regex', 'group', 'sources'] } : true"
      link-ids
      selectable
      inspector
      filter-matches
      :tail="false"
      :time-range="narrow ? { from: 2000, to: 3000 } : undefined"
      @select="picked = $event.line.message"
      @id-click="id = `${$event.kind}:${$event.value}`"
    />
  </main>
</template>
