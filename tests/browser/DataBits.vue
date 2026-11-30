<script setup lang="ts">
import { ref } from "vue"
import { LpDiff, LpJsonView } from "../../src"

const before = Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n")
const after = before.replace("line 2\n", "line 2 changed\n").replace("line 17", "line 17 changed")
const copied = ref("")
const loop: Record<string, unknown> = { name: "root" }
loop.self = loop
</script>

<template>
  <div class="flex w-[36rem] flex-col gap-6 p-6">
    <LpDiff :before="before" :after="after" title="cfg" toggle :context="1" />
    <LpJsonView :value="{ a: 1, list: [{ name: 'x' }], 'odd key': true }" :expand-depth="1" @copy="(p) => (copied = p)" />
    <p data-testid="copied">{{ copied }}</p>
    <LpJsonView text="{ nope" />
    <LpJsonView :value="loop" :expand-depth="3" data-testid="loop" />
  </div>
</template>
