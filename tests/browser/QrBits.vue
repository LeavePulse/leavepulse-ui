<script setup lang="ts">
import { ref } from "vue"
import { LpQrCode, applyTheme, presets } from "../../src"

const theme = new URLSearchParams(location.search).get("theme")
if (theme && theme in presets) applyTheme(presets[theme as keyof typeof presets])

const text = ref("https://leavepulse.dev/invite/nevery")
</script>

<template>
  <div class="flex flex-col items-start gap-4 bg-surface p-4 text-ink">
    <LpQrCode data-test="qr" :value="text" :size="200" actions />
    <LpQrCode data-test="qr-logo" :value="text" :size="160" icon="lucide:zap" />
    <LpQrCode data-test="qr-paper" :value="text" palette="paper" :size="120" :margin="2" />
    <LpQrCode data-test="qr-long" :value="'x'.repeat(3000)" :size="120" />
    <button data-test="change" @click="text = 'changed'">change</button>
  </div>
</template>
