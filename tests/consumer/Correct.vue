<script setup lang="ts">
// A correct use: must stay free of errors against the packed declarations.
import { createApp } from "vue"
import { extendLocale, LpChart, lpConfig, LpTooltip, ru } from "@leavepulse/ui"

// The README's locale path: a whole pack, and a pack with a few words changed.
createApp({}).use(lpConfig({ labels: ru }))
createApp({}).use(lpConfig({ labels: extendLocale(ru, { modal: { close: "Закрыть окно" } }) }))
</script>

<template>
  <LpTooltip content="Delete server" side="top" />
  <LpChart :series="[]" :labels="['a']" />
</template>
