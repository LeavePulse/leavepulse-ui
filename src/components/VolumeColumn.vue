<script setup lang="ts">
/* An upright volume slider with its level over it: what opens above a volume button. */
import { ref } from "vue"
import { clamp } from "../composables/clamp"
import { startPointerDrag } from "../composables/pointerDrag"
import SteadyText from "./SteadyText.vue"

const props = defineProps<{ value: number; label: string }>()
const emit = defineEmits<{ (e: "change", value: number): void; (e: "hold", held: boolean): void }>()
const rail = ref<HTMLElement | null>(null)
const held = ref(false)

function at(event: PointerEvent) {
  const box = rail.value!.getBoundingClientRect()
  emit("change", Math.round(clamp((box.bottom - event.clientY) / (box.height || 1), 0, 1) * 100) / 100)
}
function down(event: PointerEvent) {
  if (event.button !== 0) return
  held.value = true
  emit("hold", true)
  at(event)
  startPointerDrag(event, {
    move: at,
    end() {
      held.value = false
      emit("hold", false)
    },
  })
}
const STEPS: Record<string, number> = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05, PageUp: 0.1, PageDown: -0.1, Home: -1, End: 1 }
function key(event: KeyboardEvent) {
  const step = STEPS[event.key]
  if (step === undefined || event.ctrlKey || event.metaKey || event.altKey) return
  event.preventDefault()
  emit("change", Math.round(clamp(props.value + step, 0, 1) * 100) / 100)
}
</script>

<template>
  <div class="flex flex-col items-center gap-2 select-none">
    <SteadyText class="text-xs font-medium tabular-nums text-ink" :text="`${Math.round(value * 100)}%`" widest="100%" aria-hidden="true" />
    <div
      class="group/column flex h-32 w-10 touch-none cursor-pointer justify-center rounded-control py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring any-pointer-coarse:w-12"
      role="slider"
      tabindex="0"
      aria-orientation="vertical"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="Math.round(value * 100)"
      :aria-valuetext="`${Math.round(value * 100)}%`"
      :aria-label="label"
      @pointerdown="down"
      @keydown="key"
    >
      <span ref="rail" class="relative h-full w-1.5 rounded-pill bg-ink/15">
        <span class="absolute inset-x-0 bottom-0 rounded-pill bg-brand" :class="held ? '' : 'transition-[height] duration-(--duration-fast) motion-reduce:transition-none'" :style="{ height: `${value * 100}%` }" />
        <span class="absolute start-1/2 size-3.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-brand shadow-panel rtl:translate-x-1/2" :class="held ? 'scale-115' : 'transition-[bottom,scale] duration-(--duration-fast) motion-reduce:transition-none'" :style="{ bottom: `${value * 100}%` }" />
      </span>
    </div>
  </div>
</template>
