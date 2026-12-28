<script setup lang="ts">
/* Nothing in the queue, no words, no chapters: one look for all three. */
import LpEmptyState from "./LpEmptyState.vue"
import PlayerGlyph, { type PlayerGlyphName } from "./PlayerGlyph.vue"

defineProps<{ name: PlayerGlyphName; title: string; description?: string }>()
</script>

<template>
  <LpEmptyState compact :title="title" :description="description">
    <template #media><span class="grid size-11 place-items-center rounded-pill bg-surface-soft text-muted"><PlayerGlyph :name="name" :size="20" /></span></template>
  </LpEmptyState>
</template>
