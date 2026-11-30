<script setup lang="ts">
import { ref } from "vue"
import { LpButton, LpDrawer, LpModal, LpSelect, provideLpConfig } from "../../src"

// App-wide part defaults, as an app would set them once.
provideLpConfig({ ui: { modal: { footer: "justify-between" } } })
const modal = ref(false)
const bare = ref(false)
const drawer = ref(false)
const plan = ref("pro")
const plans = [
  { value: "free", label: "Free", description: "$0" },
  { value: "pro", label: "Pro", description: "$12" },
  { value: "team", label: "Team", description: "$40" },
]
</script>

<template>
  <div class="flex flex-col items-start gap-4 p-6">
    <LpButton @click="modal = true">Open modal</LpButton>
    <LpModal v-model:open="modal" title="Parts" class="border-4" data-testid="modal-panel" :ui="{ header: 'border-b border-line', title: 'text-2xl' }">
      Body
      <template #description>With a <b>slot</b> description</template>
      <template #footer><LpButton>One</LpButton><LpButton>Two</LpButton></template>
    </LpModal>
    <LpButton @click="bare = true">Open bare</LpButton>
    <LpModal v-model:open="bare" :closable="false" aria-label="Bare">
      <template #header="{ close }"><div class="flex-1 font-semibold">Own header</div><LpButton size="sm" @click="close">Done</LpButton></template>
      Nothing to close with but Done.
    </LpModal>
    <LpSelect v-model="plan" :options="plans" aria-label="Plan" searchable :ui="{ panel: 'w-80', list: 'max-h-96' }">
      <template #option="{ option, selected }"><span data-testid="own-option">{{ option.label }} · {{ option.description }}{{ selected ? " ✓" : "" }}</span></template>
      <template #selected="{ option }"><b data-testid="own-selected">{{ option?.label }} plan</b></template>
      <template #empty="{ query }"><span data-testid="own-select-empty">No plan “{{ query }}”</span></template>
    </LpSelect>
    <LpButton @click="drawer = true">Open drawer</LpButton>
    <LpDrawer v-model:open="drawer" title="Drawer parts" class="w-[30rem]" data-testid="drawer-panel" :closable="false" :ui="{ header: 'border-b border-line', body: 'p-8' }">
      Drawer body
      <template #description>Described by a slot</template>
    </LpDrawer>
  </div>
</template>
