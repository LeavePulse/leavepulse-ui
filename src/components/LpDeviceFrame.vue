<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * A screenshot or a live view in a device's frame: a browser window with its
 * address bar, a phone, a desktop app window. For landing pages and docs.
 *
 *   <LpDeviceFrame device="browser" url="panel.leavepulse.net"><img src="…" alt="The panel" /></LpDeviceFrame>
 *
 * The frame is drawn with the theme's tokens; the content (the slot) is the
 * app's, and fills the screen area. Decoration only around it.
 */
import { useMergedAttrs } from "../composables/useMergedClass"
import WindowBar from "./WindowBar.vue"

const props = withDefaults(defineProps<{ device?: "browser" | "phone" | "window"; url?: string; title?: string }>(), { device: "browser" })
const { class: rootClass, attrs: rest } = useMergedAttrs(() =>
  props.device === "phone"
    ? "relative isolate mx-auto w-full max-w-[18rem] rounded-[2.5rem] border-[10px] border-[oklch(0.2_0_0)] bg-[oklch(0.2_0_0)] shadow-panel"
    : "overflow-hidden rounded-card border border-line bg-surface-raised shadow-panel",
)
</script>

<template>
  <figure v-bind="rest" :class="rootClass" class="m-0" data-lp-device-frame :data-device="device">
    <template v-if="device === 'phone'">
      <span class="absolute left-1/2 top-2 z-10 h-5 w-20 -translate-x-1/2 rounded-full bg-[oklch(0.2_0_0)]" aria-hidden="true" />
      <div class="aspect-[9/19.5] overflow-hidden rounded-[1.9rem] bg-surface"><slot /></div>
    </template>
    <template v-else>
      <WindowBar :url="device === 'browser' ? (url ?? '') : undefined" :title="title" />
      <div class="overflow-hidden"><slot /></div>
    </template>
  </figure>
</template>
