<script setup lang="ts">
import { ref } from "vue"
import { LpButton, LpCodeBlock, LpDrawer, LpDropdownMenu, LpModal, LpRollingText, LpTableOfContents } from "../../src"

const drawer = ref(false)
const modal = ref(false)
const load = ref(38)
const items = [
  { label: "Survival", icon: "lucide:server", description: "Running, 14 of 60 players" },
  { label: "Shop", icon: "lucide:globe", description: "Hidden", disabledReason: "No access" },
  { label: "All servers" },
]
</script>

<template>
  <div class="grid gap-6 p-4">
    <LpDropdownMenu :items="items"><template #trigger><LpButton>Servers</LpButton></template></LpDropdownMenu>
    <LpButton @click="drawer = true">Open drawer</LpButton>
    <LpDrawer v-model:open="drawer" title="Drawer">Body</LpDrawer>
    <LpButton @click="modal = true">Open modal</LpButton>
    <LpModal v-model:open="modal" title="Modal">Body</LpModal>
    <div data-testid="code" style="--lp-code-string: rgb(1, 2, 3)"><LpCodeBlock lang="properties" model-value="motd=Survival" /></div>
    <div data-testid="code-plain"><LpCodeBlock lang="properties" model-value="motd=Survival" /></div>
    <LpButton @click="load = 100">Load</LpButton>
    <div data-testid="roll" style="width: 2.2ch"><LpRollingText :value="`${load}%`" :stagger="30" /></div>
    <div data-testid="roll-words" style="width: 6rem"><LpRollingText :value="load === 38 ? 'Page one with a long name' : 'Page two with a long name'" /></div>
    <div data-testid="toc-hash"><LpTableOfContents :links="[{ id: 'one', text: 'One' }]" /></div>
    <div data-testid="toc-quiet"><LpTableOfContents :links="[{ id: 'two', text: 'Two' }]" :hash="false" /></div>
    <h2 id="one">One</h2>
    <h2 id="two">Two</h2>
  </div>
</template>
