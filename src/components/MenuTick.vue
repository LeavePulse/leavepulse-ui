<script setup lang="ts">
/*
 * The mark at the head of a menu row that is ticked (`checked`) or picked
 * (`selected`). Its place is kept whether or not it is on, so the labels line
 * up; off, the place is empty, or shows the row's own icon or swatch. A dash
 * there read as "partly ticked". Both are always drawn and cross over, since
 * a menu of ticks stays open while they change. Internal: not exported.
 */
import LpIcon from "./LpIcon.vue"

defineProps<{ on: boolean; icon?: string; swatch?: string }>()

const LAYER =
  "col-start-1 row-start-1 transition-[opacity,scale] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
const AWAY = "scale-50 opacity-0"
</script>

<template>
  <span class="grid size-[15px] shrink-0 place-items-center" aria-hidden="true" data-lp-menu-tick :data-on="on ? '' : undefined">
    <span v-if="swatch" :class="[LAYER, 'size-[15px] rounded-full ring-1 ring-inset ring-ink/20', on ? AWAY : '']" :style="{ background: swatch }" />
    <LpIcon v-else-if="icon" :name="icon" :size="15" :class="[LAYER, on ? AWAY : '']" />
    <LpIcon name="lucide:check" :size="15" :class="[LAYER, on ? '' : AWAY]" />
  </span>
</template>
