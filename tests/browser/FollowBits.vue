<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue"
import { NO_BACKDROP_ATTR, setGlassBackdrop } from "../../src/theme/backdrop"
import LpHintLayer from "../../src/components/LpHintLayer.vue"
import { vHint } from "../../src/composables/useHints"
import { setLpIdle } from "../../src/composables/idle"
import { useGamepadNav } from "../../src/composables/useGamepadNav"

const shifted = ref(false)
useGamepadNav()
onMounted(() => {
  document.documentElement.setAttribute(NO_BACKDROP_ATTR, "")
  setGlassBackdrop("#123")
})
onBeforeUnmount(() => setGlassBackdrop(null))
</script>

<template>
  <div class="flex max-w-xl flex-col gap-4 p-6">
    <div class="flex gap-2">
      <button type="button" @click="setLpIdle('user', true)">Save power</button>
      <button type="button" @click="setLpIdle('user', false)">Wake</button>
      <button type="button" @click="shifted = !shifted">Shift</button>
    </div>
    <div :style="{ marginLeft: shifted ? '200px' : '0px' }">
      <button v-hint="'fresh'" type="button" data-testid="target">Something new</button>
    </div>
    <div class="lp-glass-overlay h-8 w-32" data-testid="glass" :style="{ marginLeft: shifted ? '200px' : '0px' }" />
    <LpHintLayer :fresh="['fresh']" :notes="{ fresh: { title: 'New here' } }" />
  </div>
</template>
