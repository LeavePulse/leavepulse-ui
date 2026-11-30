<script setup lang="ts">
/*
 * The title bar of a drawn window: the three lights, then an address (a
 * browser) or a title, and room at the end for the window's own actions. One
 * bar for LpDeviceFrame and LpTerminal. Decoration, except what #actions puts
 * there.
 */
defineProps<{ url?: string; title?: string; dark?: boolean }>()
</script>

<template>
  <div
    class="flex h-9 items-center gap-3 border-b px-3"
    :class="dark ? 'border-white/10' : 'border-line bg-surface-soft'"
    data-part="bar"
  >
    <span class="flex gap-1.5" aria-hidden="true"><span class="size-2.5 rounded-full bg-danger/70" /><span class="size-2.5 rounded-full bg-accent/70" /><span class="size-2.5 rounded-full bg-action/70" /></span>
    <span v-if="url !== undefined" class="mx-auto flex h-6 w-full max-w-sm items-center justify-center rounded-control bg-surface px-3 text-xs text-muted" aria-hidden="true">{{ url }}</span>
    <span v-else class="mx-auto min-w-0 flex-1 truncate text-center text-xs" :class="dark ? 'text-white/50' : 'font-medium text-muted'" aria-hidden="true">{{ title }}</span>
    <!-- Balances the lights so the middle stays centred; actions go here. -->
    <span class="flex min-w-10 shrink-0 justify-end"><slot name="actions" /></span>
  </div>
</template>
