<script setup lang="ts">
import { ref } from "vue"
import { LpButton, LpSlideConfirm } from "../../src"

const log = ref<string[]>([])
const fails = new URLSearchParams(location.search).has("fail")
const wipe = () =>
  new Promise((resolve, reject) => setTimeout(() => (fails ? reject(new Error("no")) : resolve("ok")), 150))
</script>

<template>
  <div class="flex flex-col items-start gap-6 p-6">
    <LpButton variant="danger" confirm="again" :confirm-timeout="800" @click="log.push('again')">Delete</LpButton>
    <LpButton variant="danger" confirm="hold" :hold-ms="400" hotkey="Shift+D" @click="log.push('hold')">Remove</LpButton>
    <div class="w-80">
      <LpSlideConfirm tone="danger" :action="wipe" :reset-after="0" @confirm="log.push('slide')" @done="log.push('done')" @error="log.push('error')">
        Slide to wipe
      </LpSlideConfirm>
    </div>
    <p data-testid="log">{{ log.join(",") }}</p>
  </div>
</template>
