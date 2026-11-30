<script setup lang="ts">
import { ref } from "vue"
import { LpAccordion, LpBanner, LpButton, LpButtonGroup, LpCheckboxGroup, LpInput, LpRadioGroup, LpSegmented, LpSplitButton, LpTextarea, LpTimeline } from "../../src"

const open = ref<string | string[] | null>(null)
const items = [
  { value: "a", title: "Alpha" },
  { value: "b", title: "Beta" },
  { value: "c", title: "Gamma", disabled: true },
]
const perms = ref<string[]>(["read"])
const permOpts = [
  { value: "read", label: "Read" },
  { value: "write", label: "Write" },
  { value: "admin", label: "Admin", disabled: true },
]
const levels = ref<string[]>(["warn"])
const levelOpts = [
  { value: "info", label: "Info" },
  { value: "warn", label: "Warn" },
  { value: "error", label: "Error" },
]
const plan = ref("free")
const motd = ref("hello")
const note = ref("")
const picked = ref("")
const bannerOpen = ref(true)
</script>

<template>
  <div class="flex flex-col items-start gap-6 p-6">
    <LpAccordion v-model="open" :items="items" class="w-80">
      <template #default="{ item }">Body of {{ item.title }}</template>
    </LpAccordion>
    <p data-testid="open">{{ JSON.stringify(open) }}</p>

    <LpTimeline :items="[{ id: 1, title: 'Deployed', time: new Date(), tone: 'success' }, { id: 2, title: 'Created', time: 'March 3' }]" pending="Deploying" />

    <LpBanner id="test-banner" title="Maintenance" dismissible @dismiss="bannerOpen = false" />
    <p data-testid="banner">{{ bannerOpen }}</p>

    <div role="group" aria-label="Perms wrap"><LpCheckboxGroup v-model="perms" :options="permOpts" aria-label="Perms" /></div>
    <p data-testid="perms">{{ perms.join(",") }}</p>

    <LpSegmented v-model="levels" :options="levelOpts" multiple aria-label="Levels" />
    <p data-testid="levels">{{ levels.join(",") }}</p>

    <LpRadioGroup v-model="plan" :options="[{ value: 'free', label: 'Free' }, { value: 'pro', label: 'Pro' }]" variant="cards" aria-label="Plan" />

    <LpInput v-model="motd" aria-label="MOTD" counter maxlength="10" prefix="https://" suffix=".net" />
    <LpTextarea v-model="note" aria-label="Note" counter maxlength="5" />

    <LpButtonGroup aria-label="Power">
      <LpButton variant="outline">Start</LpButton>
      <LpButton variant="outline">Stop</LpButton>
    </LpButtonGroup>
    <LpSplitButton label="Run" :items="[{ label: 'Run safely', onSelect: () => (picked = 'safe') }]" @click="picked = 'main'" />
    <p data-testid="picked">{{ picked }}</p>
  </div>
</template>
