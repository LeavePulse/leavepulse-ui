<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue"
import LpStatus from "../../src/components/LpStatus.vue"
import LpGlowBorder from "../../src/components/LpGlowBorder.vue"
import LpCard from "../../src/components/LpCard.vue"
import type { StatusKind } from "../../src/components/status"
import { bindWindowIdle, useLpIdle } from "../../src/composables/idle"
import { useInView } from "../../src/composables/useInView"

const { idle, reasons, setIdle } = useLpIdle()
const { el: watched, inView } = useInView()
const { el: loading, inView: loadingSeen } = useInView({ idle: false })
const unbind = bindWindowIdle()
const server = ref<StatusKind>("online")
onBeforeUnmount(unbind)
</script>

<template>
  <div class="flex max-w-xl flex-col gap-4 p-6">
    <output data-testid="idle">{{ idle ? "idle" : "awake" }}</output>
    <output data-testid="reasons">{{ [...reasons].sort().join(" ") }}</output>
    <div class="flex gap-2">
      <button type="button" @click="setIdle('user', true)">Save power</button>
      <button type="button" @click="setIdle('user', false)">Wake</button>
      <button type="button" @click="setIdle('minimized', true)">Minimise</button>
      <button type="button" @click="setIdle('minimized', false)">Restore</button>
    </div>
    <span data-lp-ambient data-testid="ambient" class="idle-spin inline-block size-4 bg-brand" />
    <span data-testid="work" class="idle-spin inline-block size-4 bg-brand" />
    <span data-lp-paused data-testid="held" class="idle-spin inline-block size-4 bg-brand" />
    <div class="flex items-center gap-2">
      <LpStatus :state="server" data-testid="status" />
      <button type="button" @click="server = 'starting'">Start</button>
      <button type="button" @click="server = 'online'">Up</button>
      <button type="button" @click="server = 'down'">Fail</button>
    </div>
    <LpGlowBorder data-testid="glow"><LpCard>Recommended <span data-testid="inner" class="idle-spin inline-block size-3 bg-brand" /></LpCard></LpGlowBorder>
    <LpCard glow data-testid="card-glow">Glowing card</LpCard>
    <span ref="watched" data-testid="watched">{{ inView ? "in view" : "out of view" }}</span>
    <span ref="loading" data-testid="loading">{{ loadingSeen ? "in view" : "out of view" }}</span>
    <div class="h-[150vh]" />
    <LpGlowBorder data-testid="glow-below"><LpCard>Below the fold</LpCard></LpGlowBorder>
  </div>
</template>

<style>
.idle-spin {
  animation: idle-spin 1s linear infinite;
}
@keyframes idle-spin {
  to {
    transform: rotate(1turn);
  }
}
</style>
