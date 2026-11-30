<script setup lang="ts">
import { ref } from "vue"
import { LpApp, LpButton, useOverlay } from "../../src"
import OverlayRename from "./OverlayRename.vue"

const rename = useOverlay().create<{ name: string }, string>(OverlayRename)
const result = ref("")
async function ask() {
  const answer = await rename.open({ name: "survival" })
  result.value = answer === undefined ? "(dismissed)" : answer
}
</script>

<template>
  <LpApp>
    <div class="p-6">
      <LpButton :feedback="false" @click="ask">Rename server</LpButton>
      <p data-testid="result">{{ result }}</p>
    </div>
  </LpApp>
</template>
