<script setup lang="ts">
import { ref } from "vue"
import { LpAutocomplete, LpChatComposer, LpConsoleInput, LpGhostInput, LpInput, LpNumberField, LpPasswordInput, LpTagsInput, LpTextarea } from "../../src"

const plain = ref("")
const framed = ref("")
const counted = ref("")
const area = ref("")
const grow = ref("")
const tags = ref<string[]>([])
const chat = ref("")
const ghost = ref("")
const consoleLine = ref("")
const pass = ref("")
const auto = ref("")
const num = ref<number | null>(null)
</script>

<template>
  <main class="flex w-96 flex-col gap-4 p-6">
    <LpInput v-model="plain" aria-label="plain" />
    <LpInput v-model="framed" aria-label="framed" prefix="https://" suffix=".net" clearable />
    <LpInput v-model="counted" aria-label="counted" counter maxlength="60" />
    <LpTextarea v-model="area" aria-label="area" />
    <LpTextarea v-model="grow" aria-label="grow" autosize />
    <LpTagsInput v-model="tags" aria-label="tags" />
    <LpChatComposer v-model="chat" aria-label="chat" />
    <LpGhostInput v-model="ghost" aria-label="ghost" :suggest="() => ''" />
    <LpConsoleInput v-model="consoleLine" aria-label="console" />
    <LpPasswordInput v-model="pass" aria-label="pass" />
    <LpAutocomplete v-model="auto" aria-label="auto" :options="[]" />
    <LpNumberField v-model="num" aria-label="num" />
  </main>
</template>
