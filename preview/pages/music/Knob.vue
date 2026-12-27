<script setup lang="ts">
/* A round volume of the app's own: turned by a drag up and down, the arrows or the wheel. */
import { ref } from "vue"

const props = defineProps<{ volume: number; muted: boolean; setVolume: (volume: number) => void }>()
const from = ref<{ y: number; volume: number } | null>(null)
const set = (volume: number) => props.setVolume(Math.min(1, Math.max(0, volume)))
function down(event: PointerEvent) {
  ;(event.currentTarget as Element).setPointerCapture(event.pointerId)
  from.value = { y: event.clientY, volume: props.volume }
}
const move = (event: PointerEvent) => from.value && set(from.value.volume + (from.value.y - event.clientY) / 140)
function key(event: KeyboardEvent) {
  const by = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05 }[event.key]
  if (!by) return
  event.preventDefault()
  set(props.volume + by)
}
</script>

<template>
  <svg viewBox="0 0 64 64" class="size-16 cursor-ns-resize touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring" role="slider" tabindex="0" aria-label="Volume" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round((muted ? 0 : volume) * 100)" @pointerdown="down" @pointermove="move" @pointerup="from = null" @pointercancel="from = null" @keydown="key">
    <circle cx="32" cy="32" r="26" fill="none" stroke="currentColor" stroke-width="5" class="text-ink/15" pathLength="100" stroke-dasharray="75 100" stroke-linecap="round" transform="rotate(135 32 32)" />
    <circle v-if="!muted && volume" cx="32" cy="32" r="26" fill="none" stroke="currentColor" stroke-width="5" class="text-brand" pathLength="100" :stroke-dasharray="`${volume * 75} 100`" stroke-linecap="round" transform="rotate(135 32 32)" />
    <text x="32" y="37" text-anchor="middle" class="fill-current text-sm font-semibold tabular-nums text-ink">{{ Math.round((muted ? 0 : volume) * 100) }}</text>
  </svg>
</template>
