<script setup lang="ts">
import { ref } from "vue"
import { LpConsoleInput, LpLocaleSelect } from "../../src"

const sent = ref<string[]>([])
const lang = ref("en")
const complete = (line: string) => ["time set day", "time set night", "tps"].filter((c) => c.startsWith(line))
</script>

<template>
  <div class="flex w-96 flex-col gap-3 p-6 pt-40">
    <LpConsoleInput :complete="complete" @submit="(c) => sent.push(c)" />
    <p data-testid="sent">{{ sent.join("|") }}</p>
    <LpLocaleSelect v-model="lang" aria-label="Language" />
    <p data-testid="lang">{{ lang }}</p>
  </div>
</template>
