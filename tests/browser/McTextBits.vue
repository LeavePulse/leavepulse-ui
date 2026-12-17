<script setup lang="ts">
import { ref } from "vue"
import LpMcTextInput from "../../src/components/LpMcTextInput.vue"
import LpMcText from "../../src/components/LpMcText.vue"
import { setLpIdle } from "../../src/composables/idle"

const legacy = ref("§aHello world")
const shown = ref("§aplain text")
const mini = ref("Hi <click:open_url:'https://x'>there</click>")
</script>

<template>
  <div class="flex max-w-xl flex-col gap-6 p-6">
    <LpMcTextInput v-model="legacy" markup="legacy" label="Legacy" data-testid="legacy" />
    <output data-testid="legacy-value">{{ legacy }}</output>
    <LpMcTextInput v-model="mini" markup="minimessage" label="MiniMessage" data-testid="mini" />
    <output data-testid="mini-value">{{ mini }}</output>
    <LpMcText :source="shown" markup="legacy" data-testid="shown" />
    <div class="flex gap-2">
      <button type="button" @click="shown = '§aplain §ksecret'">Obfuscate</button>
      <button type="button" @click="shown = '§aplain text'">Plain</button>
      <button type="button" @click="setLpIdle('user', true)">Save power</button>
      <button type="button" @click="setLpIdle('user', false)">Wake</button>
    </div>
  </div>
</template>
