<script setup lang="ts">
/* lp-ui: none — renders no element of its own, only the config for what is in it */
/*
 * The kit's config for a section of a page, over the app's: denser rows in a
 * sidebar, other words in a widget, another link component in an embed.
 *
 *   <LpConfigProvider :config="{ defaults: { objectRow: { size: 'xs' }, button: { size: 'sm' } } }">
 *     <Inspector />
 *   </LpConfigProvider>
 *
 * - `config` is what `lpConfig()` takes. What it does not say comes from the
 *   config around it; `labels`, `ui` and `defaults` are merged per component.
 * - `defaults` are the props a component takes when they are not written on
 *   it. A prop on the component wins, then the nearest provider, then the app.
 * - It renders no element. Overlays opened from the section take its config,
 *   wherever they are teleported.
 * - `motion` and `text` belong to the whole document and are not read here:
 *   for a section, put `data-lp-text` on an element around it.
 */
import { provideLpConfig, type LpConfig } from "../composables/useLpConfig"

const props = defineProps<{
  /** What `lpConfig()` takes, for what is inside. */
  config?: Omit<LpConfig, "motion" | "text">
}>()

defineSlots<{
  /** The section. */
  default?: () => unknown
}>()

provideLpConfig(() => props.config ?? {})
</script>

<template>
  <slot />
</template>
