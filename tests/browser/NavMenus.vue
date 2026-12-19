<script setup lang="ts">
/* Right-click menus of the navigation and surface components: links, crumbs, the pager, closable tabs, an alert. */
import { ref } from "vue"
import { LpAlert, LpBreadcrumbs, LpLink, LpPagination, LpStepper, LpTabs } from "../../src"

const page = ref(1)
const pageSize = ref(10)
const tabs = ref([
  { value: "one", label: "One" },
  { value: "two", label: "Two" },
  { value: "three", label: "Three" },
])
const tab = ref("one")
const section = ref("support")
const sections = [
  { value: "support", label: "Support", badge: 4 },
  { value: "events", label: "Events", dot: true },
  { value: "media", label: "Media" },
]
const alertShown = ref(true)
const step = ref(1)
const steps = [{ label: "Account" }, { label: "Plan" }, { label: "Pay" }]

function closeTab(value: string) {
  tabs.value = tabs.value.filter((t) => t.value !== value)
}
</script>

<template>
  <main class="flex flex-col gap-6 p-6">
    <LpLink href="/docs/start" data-testid="link">Getting started</LpLink>
    <LpBreadcrumbs :items="[{ label: 'Home', href: '/' }, { label: 'Docs', href: '/docs' }, { label: 'Menus' }]" />
    <div>
      <LpPagination v-model:page="page" v-model:page-size="pageSize" :total="200" :page-sizes="[10, 25, 50]" />
      <p data-testid="page">{{ page }}</p>
      <p data-testid="page-size">{{ pageSize }}</p>
    </div>
    <div>
      <LpTabs v-model="tab" :items="tabs" closable @close="closeTab" />
      <p data-testid="tabs">{{ tabs.map((t) => t.value).join(",") }}</p>
    </div>
    <LpTabs v-model="section" :items="sections" orientation="vertical" horizontal-below="md" label="Branches" data-testid="vertical-tabs">
      <template #panel="{ value }"><p data-testid="section-panel">{{ value }}</p></template>
    </LpTabs>
    <LpAlert v-if="alertShown" title="Saved" dismissible data-testid="alert" @dismiss="alertShown = false">All changes are stored.</LpAlert>
    <div>
      <LpStepper v-model:current="step" :steps="steps" data-testid="stepper" />
      <p data-testid="step">{{ step }}</p>
    </div>
  </main>
</template>
