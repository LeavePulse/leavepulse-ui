<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * One cell of LpBentoGrid: a visual on top (the default slot), then an icon,
 * a title and a line under it. `cols` / `rows` span the grid; `href` makes the
 * whole card a link whose arrow nudges on hover.
 */
import { useMergedAttrs } from "../composables/useMergedClass"
import LpIcon from "./LpIcon.vue"

const props = withDefaults(defineProps<{ title: string; description?: string; icon?: string; cols?: number; rows?: number; href?: string }>(), { cols: 1, rows: 1 })
const { class: rootClass, attrs: rest } = useMergedAttrs(
  () => "group/bento relative flex flex-col overflow-hidden rounded-card border border-line bg-surface-raised outline-none transition-[border-color,translate] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] hover:border-line-strong focus-visible:ring-2 focus-visible:ring-ring max-sm:!col-span-1",
)
</script>

<template>
  <component
    :is="href ? 'a' : 'article'"
    v-bind="rest"
    :href="href"
    :class="rootClass"
    :style="{ gridColumn: `span ${props.cols} / span ${props.cols}`, gridRow: `span ${props.rows} / span ${props.rows}` }"
    data-lp-bento-card
  >
    <div class="relative min-h-0 flex-1 overflow-hidden" data-part="visual"><slot /></div>
    <div class="flex flex-col gap-1 p-4" data-part="body">
      <LpIcon v-if="icon" :name="icon" :size="18" class="mb-1 text-brand" />
      <h3 class="m-0 flex items-center gap-1 text-sm font-semibold text-ink">
        {{ title }}
        <LpIcon v-if="href" name="lucide:arrow-right" :size="14" class="text-muted transition-transform duration-[var(--duration-fast)] group-hover/bento:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover/bento:-translate-x-0.5" />
      </h3>
      <p v-if="description" class="m-0 text-sm text-muted">{{ description }}</p>
    </div>
  </component>
</template>
