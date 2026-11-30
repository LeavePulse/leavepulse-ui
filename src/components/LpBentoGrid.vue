<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * A grid of feature cards in different sizes: a landing page's "what you get",
 * a launcher's "what's new". Cells span columns and rows (LpBentoCard's `cols`
 * and `rows`); on a phone every card takes the full width.
 *
 *   <LpBentoGrid :columns="3">
 *     <LpBentoCard title="Live console" :cols="2" icon="lucide:terminal">…a visual…</LpBentoCard>
 *     …
 *   </LpBentoGrid>
 */
import { useMergedAttrs } from "../composables/useMergedClass"

const props = withDefaults(defineProps<{ columns?: number; rowHeight?: string }>(), { columns: 3, rowHeight: "14rem" })
const { class: rootClass, attrs: rest } = useMergedAttrs(() => "grid gap-3 max-sm:!grid-cols-1")
</script>

<template>
  <div v-bind="rest" :class="rootClass" :style="{ gridTemplateColumns: `repeat(${props.columns}, minmax(0, 1fr))`, gridAutoRows: `minmax(${props.rowHeight}, auto)` }" data-lp-bento>
    <slot />
  </div>
</template>
