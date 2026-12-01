<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The pattern's parts, for its `ui` prop, `lpConfig({ ui: { pattern } })` and `[data-part]` CSS. */
export type PatternPart = "root"
</script>

<script setup lang="ts">
/*
 * A quiet pattern behind a section: dots, a grid, diagonal lines. For a hero,
 * an empty state, a login or a launcher splash, where a shader backdrop would
 * be too much (or too heavy for the machine).
 *
 *   <section class="relative"><LpPattern variant="grid" fade="radial" />…</section>
 *
 * - Fills its positioned parent and takes no pointer events; decoration only.
 * - `size` is the cell in px, `tone` the colour (a kit tone or any CSS colour),
 *   `opacity` its strength; `fade` masks it out toward the edges (`radial`,
 *   `top`, `bottom`) or not at all (`none`).
 * - Pure CSS: backgrounds and a mask, nothing animated.
 * - It sits under the parent's content and over the parent's own background:
 *   when the parent is not a stacking context it is made one (isolation), or
 *   the pattern would sink behind the section's background and vanish.
 */
import { computed, onMounted, ref } from "vue"
import { nodeWindow } from "../composables/realm"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { toneColor } from "./tone"

const props = withDefaults(
  defineProps<{
    variant?: "dots" | "grid" | "lines" | "cross"
    size?: number
    tone?: string
    opacity?: number
    fade?: "radial" | "top" | "bottom" | "none"
    /** Classes for the parts: root (the patterned layer). */
    ui?: UiOverrides<PatternPart>
  }>(),
  { variant: "dots", size: 20, tone: "neutral", opacity: 0.35, fade: "radial" },
)

const color = computed(() => toneColor(props.tone, "neutral"))
const style = computed(() => {
  const c = color.value
  const s = props.size
  const image = {
    dots: `radial-gradient(${c} 1px, transparent 1.5px)`,
    grid: `linear-gradient(${c} 1px, transparent 1px), linear-gradient(90deg, ${c} 1px, transparent 1px)`,
    lines: `repeating-linear-gradient(45deg, ${c} 0 1px, transparent 1px ${s / 2}px)`,
    cross: `radial-gradient(${c} 1px, transparent 1.5px), linear-gradient(${c} 1px, transparent 1px), linear-gradient(90deg, ${c} 1px, transparent 1px)`,
  }[props.variant]
  const mask = {
    radial: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
    top: "linear-gradient(to bottom, black, transparent)",
    bottom: "linear-gradient(to top, black, transparent)",
    none: "none",
  }[props.fade]
  return {
    backgroundImage: image,
    backgroundSize: props.variant === "lines" ? "auto" : props.variant === "cross" ? `${s}px ${s}px, ${s * 4}px ${s * 4}px, ${s * 4}px ${s * 4}px` : `${s}px ${s}px`,
    opacity: String(props.opacity),
    maskImage: mask,
    WebkitMaskImage: mask,
  }
})
const el = ref<HTMLElement | null>(null)
onMounted(() => {
  const parent = el.value?.parentElement
  if (!parent) return
  const cs = nodeWindow(parent).getComputedStyle(parent)
  if (cs.isolation !== "isolate" && cs.zIndex === "auto" && cs.position !== "fixed") parent.style.isolation = "isolate"
})
const ui = useUi<PatternPart>("pattern", () => ({ root: "pointer-events-none absolute inset-0 -z-[1]" }), () => props.ui)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="el" data-part="root" v-bind="rest" :class="rootClass" :style="style" aria-hidden="true" data-lp-pattern :data-variant="variant" />
</template>
