<script setup lang="ts">
import { ref } from "vue"
import { LpAlert, LpButton, LpDropdownMenu, LpLogViewer, LpCheckbox, LpFormField, LpLink, LpRadioGroup, LpStepper, LpSwitch, type RadioOption } from "../../src"

const loaders: RadioOption[] = [
  { value: "paper", label: "Paper", badge: "Recommended" },
  { value: "fabric", label: "Fabric", description: "Mods on the client and server", badge: { text: "Beta", tone: "warning" } },
  { value: "forge", label: "Forge", disabled: true, disabledReason: "Needs a paid plan" },
  { value: "vanilla", label: "Vanilla", description: "No mods", disabled: true, disabledReason: "Retired" },
]
const loader = ref("paper")
const card = ref("paper")

const steps = [
  { key: "plan", label: "Plan" },
  { key: "region", label: "Region" },
  { key: "software", label: "Software" },
  { key: "review", label: "Review" },
]
const done = ref(2)
const anywhere = ref("region")
const accept = ref(false)
const terms = ref(false)
const inner = ref(false)
const autostart = ref(false)
const eula = ref(false)
</script>

<template>
  <main class="flex w-[40rem] flex-col gap-8 p-6">
    <div data-testid="list">
      <LpRadioGroup v-model="loader" :options="loaders" aria-label="Loader" />
    </div>
    <div data-testid="cards">
      <LpRadioGroup v-model="card" :options="loaders" variant="cards" aria-label="Loader cards" />
    </div>

    <div data-testid="completed">
      <LpStepper v-model:current="done" :steps="steps" navigable />
      <output data-testid="done">{{ done }}</output>
    </div>
    <div data-testid="all">
      <LpStepper v-model:current="anywhere" :steps="steps" navigable="all" />
      <output data-testid="anywhere">{{ anywhere }}</output>
    </div>
    <div data-testid="unbound">
      <LpStepper :current="2" :steps="steps" navigable />
    </div>

    <div data-testid="boxes" class="flex flex-col gap-3">
      <LpCheckbox v-model="accept" label="Accept the rules" required />
      <LpCheckbox v-model="terms" label="Share usage data" description="Anonymous, once a day." required />
      <LpSwitch v-model="autostart" label="Start on boot" required />
    </div>
    <div data-testid="eula" class="flex flex-col gap-3">
      <LpCheckbox v-model="eula" label="I accept the EULA" error="Accept the EULA to go on">
        <template #description>You accept it yourself. <LpLink href="#eula">Read the EULA</LpLink></template>
      </LpCheckbox>
      <LpSwitch v-model="autostart" label="Keep running" error="Turn it on" />
    </div>
    <div data-testid="grouped">
      <LpFormField label="Consent" required>
        <LpCheckbox v-model="inner" label="I agree" required />
      </LpFormField>
    </div>
    <section data-testid="icon-end">
      <LpButton icon-end="lucide:arrow-right">Next</LpButton>
    </section>
    <section data-testid="busy-icons">
      <LpAlert variant="warning" icon="lucide:wifi-off" title="Reconnecting" busy>Waiting.</LpAlert>
      <LpAlert icon="lucide:refresh-cw" title="Syncing" busy>Working.</LpAlert>
    </section>
    <section data-testid="log-rails">
      <LpLogViewer :lines="[{ message: 'plain info', level: 'info' }, { message: 'a warning', level: 'warn' }]" height="6rem" />
    </section>
    <section data-testid="menu-reason">
      <LpDropdownMenu :items="[{ label: 'Start', icon: 'lucide:play', disabledReason: 'The server is already running' }, { label: 'Stop', icon: 'lucide:square' }]">
        <template #trigger><LpButton>Actions</LpButton></template>
      </LpDropdownMenu>
    </section>
  </main>
</template>
