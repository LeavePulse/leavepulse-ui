<script lang="ts">
/** The tilt's parts, for its `ui` prop, `lpConfig({ ui: { tilt } })` and `[data-part]` CSS. */
export type TiltPart = "root" | "inner" | "glare"
</script>

<script setup lang="ts">
/*
 * LpTilt — a tactile 3D-tilt wrapper. Its slot content rotates toward the
 * pointer and lifts on hover (see useTilt), so any element — a card, a stat
 * tile, a floating island illustration — gains hand-held depth by wrapping it.
 *
 *   <LpTilt :max="12" :lift="14" glare>
 *     <LpCard>…</LpCard>
 *   </LpTilt>
 *
 * The wrapper owns the `perspective` stage; the inner element is what actually
 * tilts, so sibling content outside the wrapper is unaffected. Honors reduced
 * motion (falls back to a flat, still element).
 */
import { computed } from "vue"
import { useTilt } from "../composables/useTilt"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    /** Max rotation toward the pointer, in degrees. */
    max?: number
    /** Upward lift on hover, in px. */
    lift?: number
    /** Scale on hover. */
    scale?: number
    /** Render a pointer-tracking glare highlight over the content. */
    glare?: boolean
    /** Perspective depth for the 3D stage, in px. Lower = stronger. */
    perspective?: number
    /** Class overrides per part: root (the perspective stage), inner (the element that tilts), glare (the highlight over the content). */
    ui?: UiOverrides<TiltPart>
  }>(),
  { max: 10, lift: 8, scale: 1.03, glare: false, perspective: 900 },
)

const tilt = useTilt(() => ({
  max: props.max,
  lift: props.lift,
  scale: props.scale,
  glare: props.glare,
}))

const ui = useUi<TiltPart>(
  "tilt",
  () => ({
    root: "lp-tilt-stage",
    inner: "lp-tilt-inner relative",
    glare: "pointer-events-none absolute inset-0 rounded-[inherit] mix-blend-overlay",
  }),
  () => props.ui,
)

const stageStyle = computed(() => ({ perspective: `${props.perspective}px` }))
</script>

<template>
  <div :style="stageStyle" :class="ui.root" data-lp-tilt data-part="root">
    <div
      :class="ui.inner"
      data-part="inner"
      :style="tilt.style.value"
      @pointermove="tilt.onPointerMove"
      @pointerenter="tilt.onPointerEnter"
      @pointerleave="tilt.onPointerLeave"
    >
      <slot />
      <div
        v-if="glare"
        :class="ui.glare"
        data-part="glare"
        :style="tilt.glareStyle.value"
      />
    </div>
  </div>
</template>
