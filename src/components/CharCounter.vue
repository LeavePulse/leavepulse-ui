<script setup lang="ts">
/*
 * "42/256" for a field with a length limit: muted while there is room, the
 * warning tone in the last tenth, the danger tone at the limit. Read with the
 * field (it is in its aria-describedby), not announced on every key.
 */
import { computed } from "vue"

const props = defineProps<{ value?: string; max?: number; id?: string }>()

// Counted as maxlength counts (UTF-16 units), so the counter and the field agree on an emoji.
const count = computed(() => (props.value ?? "").length)
const tone = computed(() => {
  if (!props.max) return "text-muted"
  if (count.value >= props.max) return "text-danger"
  return count.value >= props.max * 0.9 ? "text-accent" : "text-muted"
})
</script>

<template>
  <span :id="id" class="shrink-0 text-xs tabular-nums transition-colors duration-[var(--duration-fast)]" :class="tone" data-lp-counter>{{ max ? `${count}/${max}` : count }}</span>
</template>
