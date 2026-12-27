<script setup lang="ts">
/* lp-ui: none — renders no element of its own, only the providers and hosts */
/*
 * The app's root in one tag: the kit's config, tooltips, toasts, confirm()
 * dialogs and useOverlay() overlays, so none of them is forgotten.
 *
 *   <LpApp :config="{ labels: uk }" toaster-position="bottom-right">
 *     <RouterView />
 *   </LpApp>
 *
 * - `config` is what `lpConfig()` takes (labels, look, sound, ui, link
 *   component), layered over any the app installed with `app.use(lpConfig())`.
 * - `toasterPosition` places the toasts; `toaster=false` / `confirm=false`
 *   leave one out for an app that mounts its own.
 * - It renders no element of its own; the slot is the page.
 */
import { provideLpConfig, useDocumentConfig, type LpConfig } from "../composables/useLpConfig"
import LpConfirmHost from "./LpConfirmHost.vue"
import LpOverlayHost from "./LpOverlayHost.vue"
import LpToaster, { type ToasterPosition } from "./LpToaster.vue"
import LpTooltipProvider from "./LpTooltipProvider.vue"

const props = withDefaults(
  defineProps<{
    config?: LpConfig
    toaster?: boolean
    toasterPosition?: ToasterPosition
    confirm?: boolean
  }>(),
  { toaster: true, confirm: true },
)

provideLpConfig(() => props.config ?? {})
useDocumentConfig(() => props.config)
</script>

<template>
  <LpTooltipProvider>
    <slot />
    <LpToaster v-if="toaster" :position="toasterPosition" />
    <LpConfirmHost v-if="confirm" />
    <LpOverlayHost />
  </LpTooltipProvider>
</template>
