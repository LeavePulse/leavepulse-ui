<script setup lang="ts">
import { ref } from "vue"
import { LpAppShell, LpButton, LpCommandPalette, LpToaster, useToast, type Command } from "../../src"
const toast = useToast(), open = ref(false)
const items = [{ id: "a", label: "Home", icon: "lucide:inbox" }, { id: "b", label: "Work", icon: "lucide:list" }]
const commands: Command[] = [{ id: "ask", label: "How long should deleted notes be kept before they are erased for good and cannot come back?", childPlaceholder: "Your answer", children: [{ id: "x", label: "30 days", onSelect: () => {} }] }]
</script>
<template>
  <LpAppShell layout="topbar" :items="items" model-value="a" :bottom-nav="3">
    <LpButton @click="toast.success('Saved')">Say</LpButton>
    <LpButton @click="open = true">Find</LpButton>
    <LpToaster />
    <LpCommandPalette v-model:open="open" :commands="commands" />
  </LpAppShell>
</template>
