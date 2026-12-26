<script setup lang="ts">
import { ref } from "vue"
import { LpActionBar, LpFilterBar, LpInsight, LpObjectRow, LpPipeline, LpTabs } from "../../src"

const rows = ref(["Alpha", "Beta"])
const one = ref(false)
const tab = ref("eight")
const search = ref("")
const names = ["Conversation", "Permissions", "Instructions", "Spending", "Suggestions", "Consents", "Connections", "Appearance"]
const values = ["one", "two", "three", "four", "five", "six", "seven", "eight"]
const tabs = names.map((label, i) => ({ value: values[i]!, label, icon: "lucide:circle" }))
const three = [{ label: "Never offer", variant: "ghost" as const }, { label: "Not now", variant: "ghost" as const }, { label: "Show me", icon: "lucide:sparkles" }]
</script>

<template>
  <div class="flex flex-col gap-4 bg-surface p-4 text-ink">
    <button data-test="one" @click="one = !one">toggle</button>
    <button data-test="add" @click="rows.unshift('Gamma')">add</button>
    <TransitionGroup tag="div" data-test="rows" enter-active-class="row-entering duration-1000 transition-opacity" enter-from-class="opacity-0">
      <LpObjectRow v-for="row in rows" :key="row" :title="row" />
    </TransitionGroup>
    <LpInsight data-test="insight" icon="lucide:puzzle" title="Another VPN is running nearby" detail="Some sites do not open because of it. Keep only one of them on." action="What to do" more="trace 42" />
    <LpInsight data-test="insight-short" icon="lucide:puzzle" title="One line" />
    <LpPipeline data-test="pipeline" :steps="[{ key: 'run', label: 'First start', status: 'pending', description: 'Needs a name, a version and your consent to the terms of the game before it can begin' }]" />
    <LpFilterBar v-model:search="search" data-test="filters">
      <template #actions>
        <button class="h-9 w-40 shrink-0">First action</button>
        <button class="h-9 w-40 shrink-0">Second action</button>
        <button class="h-9 w-40 shrink-0">Third action</button>
      </template>
    </LpFilterBar>
    <LpTabs v-model="tab" :items="tabs" variant="bottom" label="Many" data-test="many" />
    <LpTabs :items="tabs.slice(0, 5)" variant="bottom" label="Five" data-test="five" />
    <LpActionBar
      title="First time here: Events and schedule?"
      description="A minute-long tour of what this page can do."
      icon="lucide:compass"
      :actions="one ? three.slice(2) : three"
    />
  </div>
</template>
