<script lang="ts">
/** The progressive blur's parts, for its `ui` prop, `lpConfig({ ui: { progressiveBlur } })` and `[data-part]` CSS. */
export type ProgressiveBlurPart = "root" | "layer" | "tint"

// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * An edge where content dissolves instead of being cut: the top of a list
 * under a sticky header, the foot of a feed above a floating composer, the
 * end of a row of cards. The blur grows toward the edge in steps that each
 * fade in, so there is no line where it starts.
 *
 *   <div class="relative overflow-auto">
 *     …content…
 *     <LpProgressiveBlur side="bottom" class="sticky bottom-0" />
 *   </div>
 *
 * - Place it over the edge (absolute or sticky); it takes no pointer events.
 * - `side`, `size` (how far in it reaches) and `strength` (the blur at the
 *   very edge, px). A tint of the surface colour rides along so text under
 *   it fades as well as blurs; `tint=false` drops it.
 * - Only `backdrop-filter` and a mask: nothing is measured or repainted in
 *   script. Where backdrop-filter is missing the tint alone remains.
 */
import { computed } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    side?: "top" | "bottom" | "left" | "right"
    /** How far in from the edge it reaches: any CSS length. */
    size?: string
    /** The blur at the very edge, px. */
    strength?: number
    /** Fade the surface colour in with it. */
    tint?: boolean
    /** Class overrides per part: root (the edge strip), layer (each blur step), tint (the surface-colour fade). */
    ui?: UiOverrides<ProgressiveBlurPart>
  }>(),
  { side: "bottom", size: "6rem", strength: 12, tint: true },
)

/* Six layers, each twice the blur of the one before, each masked to its own band: together a smooth ramp. */
const LAYERS = 6
const toward = computed(() => ({ top: "to top", bottom: "to bottom", left: "to left", right: "to right" })[props.side])
const layers = computed(() =>
  Array.from({ length: LAYERS }, (_, i) => {
    const blur = props.strength / 2 ** (LAYERS - 1 - i)
    const a = (i / LAYERS) * 100
    const b = ((i + 1) / LAYERS) * 100
    const c = ((i + 2) / LAYERS) * 100
    const mask = `linear-gradient(${toward.value}, transparent ${a}%, black ${b}%, black ${Math.min(100, c)}%, ${i === LAYERS - 1 ? "black" : "transparent"} ${Math.min(100, c + 100 / LAYERS)}%)`
    return { backdropFilter: `blur(${blur.toFixed(2)}px)`, WebkitBackdropFilter: `blur(${blur.toFixed(2)}px)`, maskImage: mask, WebkitMaskImage: mask }
  }),
)
const tintStyle = computed(() => ({
  background: `linear-gradient(${toward.value}, transparent, color-mix(in oklab, var(--color-surface) 85%, transparent))`,
}))

const horizontal = computed(() => props.side === "left" || props.side === "right")
const ui = useUi<ProgressiveBlurPart>(
  "progressiveBlur",
  () => ({
    root: [
      "pointer-events-none z-[1] isolate",
      horizontal.value ? "top-0 h-full" : "left-0 w-full",
      { top: "top-0", bottom: "bottom-0", left: "left-0", right: "right-0" }[props.side],
    ].join(" "),
    layer: "absolute inset-0",
    tint: "absolute inset-0",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div
    v-bind="rest"
    :class="rootClass"
    :style="horizontal ? { width: size } : { height: size }"
    aria-hidden="true"
    data-lp-progressive-blur
    data-part="root"
    :data-side="side"
  >
    <div v-for="(layer, i) in layers" :key="i" :class="ui.layer" data-part="layer" :style="layer" />
    <div v-if="tint" :class="ui.tint" data-part="tint" :style="tintStyle" />
  </div>
</template>
