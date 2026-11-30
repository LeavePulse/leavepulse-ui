<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * The skeleton turns into the content instead of being swapped for it: the
 * placeholder blurs away where it stood, the content sharpens in over it, and
 * the box grows or shrinks to the content's height in one movement, so the
 * page below slides rather than jumps.
 *
 *   <LpSkeletonMorph :loading="!user">
 *     <template #skeleton>…the shape, from .lp-skeleton-item blocks…</template>
 *     …the content…
 *   </LpSkeletonMorph>
 *
 * - `#skeleton` is laid out like LpSkeleton's wrapper form: the same markup
 *   with its text swapped for `.lp-skeleton-item` blocks, so the two match.
 * - Going back to loading morphs the other way.
 * - `aria-busy` while loading; the skeleton is hidden from screen readers.
 *   Under reduced motion it switches at once.
 */
import { nextTick, ref, watch } from "vue"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import { useMergedAttrs } from "../composables/useMergedClass"
import LpSkeleton from "./LpSkeleton.vue"

const props = withDefaults(
  defineProps<{
    loading: boolean
    /** Show the skeleton at once rather than after LpSkeleton's short wait. */
    immediate?: boolean
  }>(),
  { immediate: false },
)

const box = ref<HTMLElement | null>(null)

/* Measure before the swap, then animate the height from there to the new one. */
watch(
  () => props.loading,
  async () => {
    const el = box.value
    if (!el || prefersReducedMotion(el.ownerDocument.defaultView ?? undefined)) return
    const from = el.offsetHeight
    await nextTick()
    const to = el.offsetHeight
    if (Math.abs(to - from) < 1) return
    // Clipped only while the height travels: at rest a focus ring or a shadow at the edge shows whole.
    el.style.overflow = "hidden"
    el.animate([{ height: `${from}px` }, { height: `${to}px` }], {
      duration: durationToken("duration-slow", 320, el),
      easing: easingToken("ease-travel", undefined, el),
    }).finished.finally(() => (el.style.overflow = ""))
  },
  { flush: "pre" },
)

const { class: rootClass, attrs: rest } = useMergedAttrs(() => "relative")
</script>

<template>
  <div ref="box" v-bind="rest" :class="rootClass" :aria-busy="loading ? 'true' : undefined" data-lp-skeleton-morph :data-state="loading ? 'loading' : 'ready'">
    <Transition
      enter-active-class="transition-[opacity,filter,translate] duration-[var(--duration-slow)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      enter-from-class="opacity-0 blur-[6px] translate-y-1"
      leave-active-class="absolute inset-x-0 top-0 transition-[opacity,filter] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      leave-to-class="opacity-0 blur-[6px]"
    >
      <LpSkeleton v-if="loading" key="skeleton" :immediate="immediate">
        <slot name="skeleton" />
      </LpSkeleton>
      <div v-else key="content">
        <slot />
      </div>
    </Transition>
  </div>
</template>
