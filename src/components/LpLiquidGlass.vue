<script lang="ts">
/** The liquid glass's parts, for its `ui` prop, `lpConfig({ ui: { liquidGlass } })` and `[data-part]` CSS. */
export type LiquidGlassPart = "root" | "rim"

// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * A pane of liquid glass, the way Apple's newest interfaces draw it: the page
 * behind it is not just blurred but bent. Toward the rim the glass curves and
 * pulls in what lies just outside, the colours part a little at the edge (a
 * prism's fringe), and a thin light runs along the rim from the top left.
 *
 *   <LpLiquidGlass class="rounded-full px-5 py-2.5">Now playing</LpLiquidGlass>
 *
 * - `bend` (0..1) is how strongly the rim refracts, `fringe` (0..0.4) how far
 *   the colours part, `frost` (px) an optional blur under the bend for text
 *   that must stay legible; `radius` (px) the corner the refraction follows
 *   (default: the element's own border radius).
 * - True refraction of the live page is drawn by Chromium; elsewhere the pane
 *   falls back to the kit's frosted glass (blur and saturation), with the same
 *   rim light, so it still reads as glass.
 * - Decoration only: the content inside is the app's and stays crisp.
 */
import { computed, onBeforeUnmount, ref, useId, watch } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { nodeWindow } from "../composables/realm"
import { useResizeObserver } from "../composables/useResizeObserver"
import { glassMap, refractsBackdrop, type GlassMap } from "./liquidGlass"

const props = withDefaults(
  defineProps<{
    /** How strongly the rim bends what is behind, 0..1. */
    bend?: number
    /** How far the colours part at the rim, 0..0.4. */
    fringe?: number
    /** A blur under the bend, px, for legibility over busy content. */
    frost?: number
    /** The corner the refraction follows, px; unset reads the element's border radius. */
    radius?: number
    /** Class overrides per part: root (the pane), rim (the light along its edge). */
    ui?: UiOverrides<LiquidGlassPart>
  }>(),
  { bend: 0.75, fringe: 0.3, frost: 0, radius: undefined },
)

const el = ref<HTMLElement | null>(null)
const id = `lp-glass-${useId()}`
const size = ref({ w: 0, h: 0, r: 0 })
const map = ref<GlassMap | null>(null)
const refracts = ref(false)

useResizeObserver(
  el,
  (_, node) => {
    const box = node as HTMLElement
    const win = nodeWindow(box)
    const r = props.radius ?? (Number.parseFloat(win.getComputedStyle(box).borderTopLeftRadius) || 0)
    size.value = { w: box.clientWidth, h: box.clientHeight, r }
  },
  { immediate: true },
)
watch(
  [size, () => props.radius],
  () => {
    const box = el.value
    if (!box || !size.value.w || !size.value.h) return
    refracts.value = refractsBackdrop(nodeWindow(box))
    if (!refracts.value) return
    map.value = glassMap(box.ownerDocument, size.value.w, size.value.h, props.radius ?? size.value.r)
  },
  { deep: true },
)
onBeforeUnmount(() => (map.value = null))

/* The pull per channel: red the most, blue the least, so the edge splits into a fringe. */
const scales = computed(() => {
  const base = (map.value?.reach ?? 0) * props.bend * 2
  const f = props.fringe
  return { r: base * (1 + f), g: base, b: base * (1 - f) }
})

const backdrop = computed(() => {
  const frost = props.frost ? ` blur(${props.frost}px)` : ""
  if (refracts.value && map.value) return `url(#${id})${frost} saturate(150%)`
  return `blur(${props.frost || 18}px) saturate(170%)`
})

const ui = useUi<LiquidGlassPart>(
  "liquidGlass",
  () => ({
    root: "lp-liquid-glass relative isolate overflow-hidden bg-[color-mix(in_srgb,var(--color-surface-raised)_14%,transparent)] shadow-[0_9px_26px_-8px_rgb(0_0_0/0.3)]",
    rim: "lp-liquid-glass__rim pointer-events-none absolute inset-0 rounded-[inherit]",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="el" v-bind="rest" :class="rootClass" :style="{ backdropFilter: backdrop, WebkitBackdropFilter: backdrop }" data-lp-liquid-glass data-part="root" :data-refracts="refracts && map ? '' : undefined">
    <!-- The lens: the map pulls each channel by a slightly different amount, then the three are put back together. -->
    <svg v-if="refracts && map" class="pointer-events-none absolute size-0" aria-hidden="true" focusable="false">
      <filter :id="id" x="0" y="0" :width="size.w" :height="size.h" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
        <feImage :href="map.url" x="0" y="0" :width="size.w" :height="size.h" preserveAspectRatio="none" result="map" />
        <feDisplacementMap in="SourceGraphic" in2="map" :scale="scales.r" xChannelSelector="R" yChannelSelector="G" result="dr" />
        <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
        <feDisplacementMap in="SourceGraphic" in2="map" :scale="scales.g" xChannelSelector="R" yChannelSelector="G" result="dg" />
        <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="green" />
        <feDisplacementMap in="SourceGraphic" in2="map" :scale="scales.b" xChannelSelector="R" yChannelSelector="G" result="db" />
        <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="blue" />
        <feBlend in="red" in2="green" mode="screen" result="rg" />
        <feBlend in="rg" in2="blue" mode="screen" />
      </filter>
    </svg>
    <!-- The rim light: bright where the light falls (top left), a faint line on the far side. -->
    <span :class="ui.rim" data-part="rim" aria-hidden="true" />
    <slot />
  </div>
</template>

<style scoped>
@layer components {
  .lp-liquid-glass__rim {
    box-shadow:
      inset 1px 1px 0 0 rgb(255 255 255 / 0.55),
      inset -1px -1px 0 0 rgb(255 255 255 / 0.18),
      inset 0 0 6px 0 rgb(255 255 255 / 0.12);
  }
}
</style>
