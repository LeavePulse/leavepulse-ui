<script setup lang="ts">
import { ref } from "vue"
import { LpButton, LpCommandPalette, type Command } from "../../src"

const open = ref(false)
const commands: Command[] = [
  { id: "deploy", label: "Deploy", group: "Actions", onSelect: () => {} },
  { id: "logs", label: "Open logs", group: "Actions", onSelect: () => {} },
]
</script>

<template>
  <div class="p-6">
    <LpButton @click="open = true">Open palette</LpButton>
    <LpCommandPalette v-model:open="open" :commands="commands" :hotkey="false" class="border-4" :ui="{ group: 'normal-case', item: 'py-3' }" :footer="false">
      <template #item="{ command, selected }"><span data-testid="own-row">{{ command.label }}{{ selected ? " ◀" : "" }}</span></template>
      <template #group="{ label }">— {{ label }} —</template>
      <template #empty="{ query }"><span data-testid="own-empty">Nothing for “{{ query }}”</span></template>
      <template #search-end><span data-testid="own-search-end">AI</span></template>
    </LpCommandPalette>
  </div>
</template>
