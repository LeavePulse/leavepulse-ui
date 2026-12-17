<script setup lang="ts">
import { ref } from "vue"
import { LpButton, LpSwitch, LpToaster, setLpIdle, useSound, useToast } from "../../src"

const sound = useSound()
const wifi = ref(false)
const toast = useToast()
</script>

<template>
  <div class="flex flex-col items-start gap-4 p-6">
    <LpSwitch v-model="sound.enabled.value" label="Interface sounds" />
    <LpSwitch v-model="wifi" label="Wi-Fi" />
    <LpButton @click="toast.success('Saved')">Toast</LpButton>
    <LpButton @click="sound.play('success', { force: true })">Preview</LpButton>
    <LpButton @click="setLpIdle('user', true)">Save power</LpButton>
    <LpToaster />
  </div>
</template>
