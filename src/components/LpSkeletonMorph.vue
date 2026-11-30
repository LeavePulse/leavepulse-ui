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
import { useMergedAttrs } from "../composables/useMergedClass"
import LpShift from "./LpShift.vue"
import LpSkeleton from "./LpSkeleton.vue"

defineProps<{
  loading: boolean
  /** Show the skeleton at once rather than after LpSkeleton's short wait. */
  immediate?: boolean
}>()

const { class: rootClass, attrs: rest } = useMergedAttrs(() => "relative")
</script>

<template>
  <div v-bind="rest" :class="rootClass" :aria-busy="loading ? 'true' : undefined" data-lp-skeleton-morph :data-state="loading ? 'loading' : 'ready'">
    <!-- The box eases to the content's height (LpShift), so the page below slides rather than jumps. -->
    <LpShift axis="height" class="relative">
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
    </LpShift>
  </div>
</template>
