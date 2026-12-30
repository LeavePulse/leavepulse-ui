<script setup lang="ts">
import { ref } from "vue"
import { LpCheckbox, LpInput, LpNumberField, LpSwitch, LpTextarea } from "../../src"
/* Controls whose only word of their own is an error that comes and goes. */
const text = ref("")
const long = ref("")
const n = ref(2)
const rules = ref(true)
const on = ref(true)
const plain = ref("")
</script>

<template>
  <main class="flex w-96 flex-col gap-4 bg-surface p-6 text-ink">
    <LpInput v-model="text" aria-label="Name" :error="text.length === 1 ? 'Two letters at least' : undefined" />
    <p data-after="text">after</p>
    <LpInput v-model="plain" aria-label="Plain" />
    <p data-after="plain">after</p>
    <LpTextarea v-model="long" aria-label="About" :error="long.length === 1 ? 'Say more' : undefined" />
    <LpNumberField v-model="n" aria-label="Count" :error="n > 2 ? 'Two at most' : undefined" />
    <LpCheckbox v-model="rules" label="I accept the rules" :error="rules ? undefined : 'Accept the rules to go on'" />
    <p data-after="box">after</p>
    <LpSwitch v-model="on" label="Start on boot" :error="on ? undefined : 'It has to'" />
  </main>
</template>
