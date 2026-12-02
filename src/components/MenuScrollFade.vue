<script setup lang="ts">
/*
 * A fade at one end of a menu panel that scrolls: rows past that edge melt
 * into the panel instead of being cut mid-row, so a clipped menu reads as one
 * to scroll (a menu in a short frame showed a lone divider at its foot, like a
 * row that failed to draw). Shown only while there is more beyond the edge.
 * Put one first in the panel with edge="start" and one last with edge="end";
 * each watches its own scroll parent.
 */
import { onBeforeUnmount, onMounted, ref } from "vue"
import { nodeWindow } from "../composables/realm"
import LpIcon from "./LpIcon.vue"

const props = defineProps<{ edge: "start" | "end" }>()

const el = ref<HTMLElement | null>(null)
const more = ref(false)
let scroller: HTMLElement | null = null
let resize: ResizeObserver | undefined

function measure() {
  if (!scroller) return
  const { scrollTop, scrollHeight, clientHeight } = scroller
  more.value = props.edge === "start" ? scrollTop > 1 : scrollTop < scrollHeight - clientHeight - 1
}

onMounted(() => {
  scroller = el.value?.parentElement ?? null
  if (!scroller) return
  scroller.addEventListener("scroll", measure, { passive: true })
  const Observer = nodeWindow(scroller).ResizeObserver
  if (Observer) {
    resize = new Observer(measure)
    resize.observe(scroller)
  }
  measure()
})
onBeforeUnmount(() => {
  scroller?.removeEventListener("scroll", measure)
  resize?.disconnect()
})
</script>

<template>
  <div
    ref="el"
    aria-hidden="true"
    data-part="scroll-fade"
    :data-edge="edge"
    :data-more="more ? '' : undefined"
    class="pointer-events-none sticky z-10 -mx-1 h-0"
    :class="edge === 'start' ? 'top-0' : 'bottom-0'"
  >
    <div
      class="absolute inset-x-0 flex h-8 justify-center from-surface-overlay from-40% to-transparent text-muted opacity-0 transition-opacity duration-(--duration-fast) ease-(--ease-emphasized) motion-reduce:transition-none"
      :class="[edge === 'start' ? '-top-1 items-start bg-linear-to-b pt-0.5' : '-bottom-1 items-end bg-linear-to-t pb-0.5', more ? 'opacity-100' : '']"
    >
      <LpIcon :name="edge === 'start' ? 'lucide:chevron-up' : 'lucide:chevron-down'" :size="14" />
    </div>
  </div>
</template>
