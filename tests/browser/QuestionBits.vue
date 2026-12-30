<script setup lang="ts">
import { ref } from "vue"
import { applyTheme, dark, light, LpQuestion } from "../../src"
const query = new URLSearchParams(location.search)
applyTheme(query.has("light") ? light : dark)
const answer = ref<string | null>(null)
const day = ref<string | null>(null)
const free = ref<string | null>("Notes")
const busy = ref(false)
const error = ref("")
const allow = ref(true)
const shut = ref(false)
const log = ref<string[]>([])
const terms = [
  { value: "14", label: "14 days", description: "Takes 6 GB. Older ones cannot be brought back." },
  { value: "30", label: "30 days", description: "Takes 13 GB, enough for a month's report.", suggested: true, badge: "Suggested" },
  { value: "all", label: "Keep them all", disabled: true, description: "The disk is too small." },
]
const days = [{ value: "today", label: "Today", suggested: true }, { value: "tomorrow", label: "Tomorrow" }, { value: "monday", label: "On Monday" }]
Object.assign(window, { answer, busy, error, allow, log })
</script>

<template>
  <main class="flex min-h-screen flex-col gap-6 bg-surface p-6 text-ink" :dir="query.has('rtl') ? 'rtl' : undefined">
    <LpQuestion
      v-model="answer" data-testid="q" title="How long should backups be kept?" description="They are made every night. The disk has 40 GB left."
      :options="terms" custom :number-keys="query.has('keys')" :busy="busy" :error="error" status="Sent" :before-change="() => allow" @answer="(v, own) => log.push(`${v}|${own}`)" @change="log.push('change')"
    >
      <template #header>Asked by the backup job, 12 minutes ago</template>
    </LpQuestion>
    <LpQuestion v-model="day" data-testid="inline" v-model:open="shut" title="When shall I move the meeting to?" :options="days" layout="inline" surface="plain" :number-keys="query.has('keys')"><template #header>From the calendar</template></LpQuestion>
    <LpQuestion v-model="free" data-testid="free" title="What should the new section be called?" custom surface="inset" />
  </main>
</template>
