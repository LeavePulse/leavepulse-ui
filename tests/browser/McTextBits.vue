<script setup lang="ts">
import { ref } from "vue"
import LpMcTextInput from "../../src/components/LpMcTextInput.vue"

const legacy = ref("§aHello world")
const mini = ref("Hi <click:open_url:'https://x'>there</click>")
</script>

<template>
  <div class="flex max-w-xl flex-col gap-6 p-6">
    <LpMcTextInput v-model="legacy" markup="legacy" label="Legacy" data-testid="legacy" />
    <output data-testid="legacy-value">{{ legacy }}</output>
    <LpMcTextInput v-model="mini" markup="minimessage" label="MiniMessage" data-testid="mini" />
    <output data-testid="mini-value">{{ mini }}</output>
  </div>
</template>
