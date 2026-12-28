<script setup lang="ts">
import { ref } from "vue"
import { LpButton, LpConfirmHost, LpSlideConfirm, confirm } from "../../src"

const log = ref<string[]>([])
const fails = new URLSearchParams(location.search).has("fail")
const wipe = () =>
  new Promise((resolve, reject) => setTimeout(() => (fails ? reject(new Error("no")) : resolve("ok")), 150))
const destroy = async () => {
  if (await confirm({ title: "Destroy prod-db?", danger: true, confirmLabel: "Destroy", requireText: "prod-db", action: () => log.value.push("typed") })) log.value.push("destroyed")
}
</script>

<template>
  <div class="flex flex-col items-start gap-6 p-6">
    <LpButton variant="danger" confirm="again" :confirm-timeout="800" @click="log.push('again')">Delete</LpButton>
    <LpButton variant="ghost" size="sm" icon="lucide:trash-2" aria-label="Trash row" confirm="again" @click="log.push('icon')" />
    <LpButton variant="danger" confirm="hold" :hold-ms="400" hotkey="Shift+D" @click="log.push('hold')">Remove</LpButton>
    <div class="w-80">
      <LpSlideConfirm tone="danger" :action="wipe" :reset-after="0" @confirm="log.push('slide')" @done="log.push('done')" @error="log.push('error')">
        Slide to wipe
      </LpSlideConfirm>
    </div>
    <LpButton variant="danger" @click="destroy">Destroy database</LpButton>
    <LpConfirmHost />
    <p data-testid="log">{{ log.join(",") }}</p>
  </div>
</template>
