<script setup lang="ts">
import { ref } from "vue"
import { LpLogViewer, LpObjectRow, LpRollingText, LpTabs, type LogLine } from "../../src"

/* A rolling figure whose changed part has a space at its edge. */
const count = ref("3/20")
const stepped = ref("3")

/* A console filling its column, its fold of repeats bound. */
const lines: LogLine[] = Array.from({ length: 60 }, (_, i) => ({ message: `[12:00:${String(i % 60).padStart(2, "0")} INFO]: job ${i} done` }))
const group = ref(false)
const persistKey = new URLSearchParams(location.search).get("persist") ?? undefined

/* Rows picked quietly. */
const picked = ref("b")

const tab = ref("logs")
const tabs = [
  { value: "logs", label: "Logs" },
  { value: "files", label: "Files" },
]
Object.assign(window, { consoleAsks: { count, stepped, group, picked } })
</script>

<template>
  <div class="space-y-6 p-6">
    <section class="text-lg whitespace-pre" data-testid="rolling">
      <LpRollingText :value="count" data-testid="partial" />
      <span class="mx-4" />
      <LpRollingText :value="`${stepped} / 20`" :stagger="40" data-testid="columns" />
    </section>

    <div class="flex h-72 flex-col" data-testid="fill-parent">
      <div class="h-10 shrink-0">header</div>
      <LpLogViewer :lines="lines" parse height="fill" toolbar tools v-model:group="group" :persist="persistKey" data-testid="fill" />
    </div>
    <span data-testid="group-value">{{ group }}</span>

    <div class="w-96">
      <LpObjectRow
        v-for="id in ['a', 'b']"
        :key="id"
        icon="lucide:server"
        :title="`Server ${id}`"
        :selected="picked === id"
        selected-look="quiet"
        :data-testid="`row-${id}`"
        @select="picked = id"
      />
      <LpObjectRow title="Filled" selected data-testid="row-fill" />
    </div>

    <div class="w-[640px]" data-testid="tabs-box">
      <LpTabs v-model="tab" :items="tabs" variant="underline">
        <template #trailing><button type="button" data-testid="trailing">Clear</button></template>
      </LpTabs>
    </div>
  </div>
</template>
