<script setup lang="ts">
/* lp-ui: none — renders the overlays opened through useOverlay(), styled through their own ui */
/*
 * Renders the overlays opened through `useOverlay()`. Mount one near the app
 * root, beside LpToaster and LpConfirmHost (LpApp mounts all three).
 */
import { overlayStack } from "./overlay"
</script>

<template>
  <component
    :is="entry.component"
    v-for="entry in overlayStack"
    :key="entry.id"
    v-bind="entry.props"
    :open="entry.open.value"
    @update:open="(value: boolean) => !value && entry.settle(undefined)"
    @close="(value: unknown) => entry.settle(value)"
  />
</template>
