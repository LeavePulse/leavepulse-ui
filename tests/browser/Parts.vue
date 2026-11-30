<script setup lang="ts">
import { ref } from "vue"
import { LpButton, LpModal, provideLpConfig } from "../../src"

// App-wide part defaults, as an app would set them once.
provideLpConfig({ ui: { modal: { footer: "justify-between" } } })
const modal = ref(false)
const bare = ref(false)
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
  </div>
</template>
