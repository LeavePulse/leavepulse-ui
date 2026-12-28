<script setup lang="ts">
import { ref } from "vue"
import { LpConsoleInput, LpLocaleSelect } from "../../src"

const sent = ref<string[]>([])
const lang = ref("en")
const complete = (line: string) => ["time set day", "time set night", "tps"].filter((c) => c.startsWith(line))

// As a server's command tree answers: the word under the caret is replaced, each with a note and a kind.
const treeLine = ref("")
const sent2 = ref<string[]>([])
const tree: Record<string, { text: string; tooltip?: string; icon: string }[]> = {
  "": [
    { text: "gamemode", tooltip: "Set a player's game mode", icon: "lucide:terminal" },
    { text: "give", tooltip: "Give an item", icon: "lucide:terminal" },
  ],
  "give ": [
    { text: "Steve", tooltip: "online", icon: "lucide:user" },
    { text: "Alex", tooltip: "online", icon: "lucide:user" },
  ],
}
function completeTree(line: string, caret: number) {
  const before = line.slice(0, caret)
  const start = before.lastIndexOf(" ") + 1
  const word = before.slice(start)
  const items = (tree[before.slice(0, start)] ?? []).filter((i) => i.text.toLowerCase().startsWith(word.toLowerCase()))
  return items.map((i) => ({ line: line.slice(0, start) + i.text + line.slice(caret), label: i.text, detail: i.tooltip, icon: i.icon }))
}
</script>

<template>
  <div class="flex w-96 flex-col gap-3 p-6 pt-40">
    <button type="button">Before</button>
    <LpConsoleInput :complete="complete" @submit="(c) => sent.push(c)" />
    <p data-testid="sent">{{ sent.join("|") }}</p>
    <button type="button" @click="treeLine = 'give '">Shortcut</button>
    <LpConsoleInput v-model="treeLine" :complete="completeTree" :labels="{ input: 'Tree' }" data-testid="tree" @submit="(c) => sent2.push(c)" />
    <p data-testid="sent2">{{ sent2.join("|") }}</p>
    <LpLocaleSelect v-model="lang" aria-label="Language" />
    <p data-testid="lang">{{ lang }}</p>
  </div>
</template>
