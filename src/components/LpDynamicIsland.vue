<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * A small dark pill that grows into whatever is going on and shrinks back
 * when it is over: an upload's progress, a call, a timer, "deployed". It
 * keeps one place on screen for live activity instead of a toast per event.
 *
 *   <LpDynamicIsland :view="state">
 *     <template #idle>…</template>
 *     <template #upload>…progress…</template>
 *     <template #done>…</template>
 *   </LpDynamicIsland>
 *
 * - `view` names the slot shown. The pill takes that content's own size, and
 *   changing it morphs the pill to the new size (width, height and corner
 *   together) while the old content blurs out and the new one in.
 * - A view of `null` or one with no slot collapses it to the bare pill.
 * - A screen reader hears each new view once, as it arrives (its text then),
 *   not every change inside it (an upload's percent). The content is the
 *   app's: buttons in it work as anywhere.
 * - Under reduced motion it changes size at once.
 */
import LpLiveRegion from "./LpLiveRegion.vue"
import { useAnnounce } from "../composables/useAnnounce"
import { computed, nextTick, ref, useSlots, watch } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useResizeObserver } from "../composables/useResizeObserver"

const props = withDefaults(
  defineProps<{
    /** The slot to show; null or a missing one is the bare pill. */
    view?: string | null
    /** The bare pill's size, px. */
    idleWidth?: number
    idleHeight?: number
  }>(),
  { view: null, idleWidth: 120, idleHeight: 34 },
)

const slots = useSlots()
const current = computed(() => (props.view && slots[props.view] ? props.view : null))

const inner = ref<HTMLElement | null>(null)
/* The view coming in is the one measured; the one leaving lets go of nothing. */
const keepInner = (el: unknown) => {
  if (el) inner.value = el as HTMLElement
}
const size = ref<{ w: number; h: number } | null>(null)
useResizeObserver(
  inner,
  (_, el) => {
    const box = el as HTMLElement
    size.value = { w: box.offsetWidth, h: box.offsetHeight }
  },
  { immediate: true },
)

const width = computed(() => (current.value && size.value ? size.value.w : props.idleWidth))
const height = computed(() => (current.value && size.value ? size.value.h : props.idleHeight))
/* A short pill is fully round; a tall card keeps a generous, not a half-height, corner. */
const radius = computed(() => Math.min(height.value / 2, 28))

/* Said once per view, from the view's text as it first shows. */
const said = useAnnounce()
watch(current, async (view) => {
  await nextTick()
  said.say(view ? (inner.value?.textContent ?? "").replace(/\s+/g, " ").trim() : "")
})

const { class: rootClass, attrs: rest } = useMergedAttrs(() =>
  "relative overflow-hidden bg-[oklch(0.16_0_0)] text-white shadow-panel ring-1 ring-white/10 transition-[width,height,border-radius] duration-[var(--duration-slow)] ease-[var(--ease-settle)] motion-reduce:transition-none",
)
</script>

<template>
  <div
    v-bind="rest"
    :class="rootClass"
    :style="{ width: `${width}px`, height: `${height}px`, borderRadius: `${radius}px` }"
    data-lp-dynamic-island
    :data-view="current ?? 'idle'"
  >
    <!-- Measured at its natural size, laid over the top-left so the pill can grow toward it. -->
    <Transition
      enter-active-class="transition-[opacity,filter,scale] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      enter-from-class="opacity-0 blur-sm scale-95"
      leave-active-class="absolute left-0 top-0 transition-[opacity,filter,scale] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      leave-to-class="opacity-0 blur-sm scale-95"
    >
      <div v-if="current" :key="current" :ref="keepInner" class="w-max max-w-[min(32rem,calc(100vw-2rem))] origin-top">
        <slot :name="current" />
      </div>
    </Transition>
    <LpLiveRegion :text="said.text" />
  </div>
</template>
