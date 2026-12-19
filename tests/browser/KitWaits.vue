<script setup lang="ts">
import { ref } from "vue"
import { LpDataList, LpInsight, LpLogViewer, LpTable } from "../../src"

const columns = [{ key: "name", label: "Dialog" }, { key: "last", label: "Last message" }]
const dialogs = ref(Array.from({ length: 40 }, (_, i) => ({ name: `dialog-${i}`, last: `message ${i}` })))
const asked = ref<Array<{ start: number; end: number }>>([])
function load(range: { start: number; end: number }) {
  asked.value.push(range)
  const end = Math.min(range.end + 20, 5000)
  const more = Array.from({ length: end - dialogs.value.length }, (_, k) => ({ name: `dialog-${dialogs.value.length + k}`, last: `message ${dialogs.value.length + k}` }))
  dialogs.value = [...dialogs.value, ...more]
}
const facts = Array.from({ length: 10 }, (_, i) => ({ key: `fact-${i}`, label: `node_${i}`, value: `10.0.0.${i}` }))
const factsAsked = ref<Array<{ start: number; end: number }>>([])
</script>

<template>
  <div class="grid grid-cols-2 gap-4 p-4">
    <LpLogViewer :lines="[]" height="160px" data-testid="log" />
    <LpInsight
      icon="lucide:triangle-alert"
      tone="danger"
      title="The server did not start"
      detail="The port is taken by another process"
      action="Retry"
      more="request 7f3a9c · node fra-1 · exit 98"
      data-testid="insight"
    />
    <div>
      <LpTable class="h-80" :columns="columns" :rows="dialogs" row-key="name" :virtual-row-height="40" :virtual-total="5000" data-testid="inbox" @load-rows="load" />
      <p data-testid="inbox-asked">{{ asked.length ? `${asked.at(-1)!.start}-${asked.at(-1)!.end}` : "none" }}</p>
    </div>
    <div class="h-60 overflow-y-auto" data-testid="facts">
      <LpDataList :items="facts" :virtual-row-height="41" :virtual-total="300" @load-rows="(r) => factsAsked.push(r)" />
      <p data-testid="facts-asked">{{ factsAsked.length ? `${factsAsked.at(-1)!.start}-${factsAsked.at(-1)!.end}` : "none" }}</p>
    </div>
  </div>
</template>
