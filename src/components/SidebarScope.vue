<script setup lang="ts">
/*
 * An LpSidebar detail: tells the blocks in the sidebar's slots (LpSidebarCard,
 * LpSidebarAccount, LpSidebarMeta) whether they stand in the icon rail. The
 * phone drawer draws the same slots and is never compact, though the rail it
 * mirrors may be, so it wraps them in one of these set to false.
 */
import { computed, provide } from "vue"
import { SIDEBAR_SCOPE } from "./sidebar"

const props = defineProps<{ compact: boolean }>()
provide(SIDEBAR_SCOPE, { compact: computed(() => props.compact), labelled: computed(() => false) })
</script>

<template>
  <slot />
</template>
