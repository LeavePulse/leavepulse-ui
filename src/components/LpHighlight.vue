<script lang="ts">
/** The highlight's parts (named apart from the command search's HighlightPart), for its `ui` prop, `lpConfig({ ui: { highlight } })` and `[data-part]` CSS. */
export type TextHighlightPart = "root" | "marker" | "stroke"

// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * A phrase marked the way a pen would: a highlighter sweep, an underline or a
 * circle drawn round it, as it comes into view. For the one phrase in a
 * headline or an onboarding line that carries the point.
 *
 *   <h1>Run your server <LpHighlight>in one click</LpHighlight></h1>
 *   <LpHighlight variant="circle" tone="danger">not</LpHighlight>
 *
 * - `variant`: `marker` (default), `underline`, `circle`; `tone` its colour.
 * - Drawn once when scrolled into view (`delay` ms after); under reduced
 *   motion it is simply there. The text stays plain text to a screen reader.
 */
import { computed } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useReveal } from "../composables/useReveal"
import { toneLook } from "./tone"

const props = withDefaults(
  defineProps<{
    variant?: "marker" | "underline" | "circle"
    tone?: string
    delay?: number
    /** Class overrides per part: root (the phrase), marker (the highlighter sweep), stroke (the drawn underline or circle). */
    ui?: UiOverrides<TextHighlightPart>
  }>(),
  { variant: "marker", tone: "brand", delay: 150 },
)
const { el, revealed } = useReveal({ threshold: 0.6 })
const color = computed(() => toneLook(props.tone, "brand").color)
const ui = useUi<TextHighlightPart>(
  "highlight",
  () => ({
    root: "relative isolate inline-block whitespace-nowrap",
    marker:
      "absolute inset-x-[-0.15em] bottom-[0.05em] top-[0.45em] -z-[1] origin-left rounded-[0.2em] transition-[scale] duration-[var(--duration-slow)] ease-[var(--ease-travel)] motion-reduce:transition-none rtl:origin-right",
    stroke: "pointer-events-none absolute overflow-visible",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <span ref="el" v-bind="rest" :class="rootClass" :data-drawn="revealed ? '' : undefined" data-lp-highlight data-part="root" :data-variant="variant">
    <span
      v-if="variant === 'marker'"
      :class="ui.marker"
      data-part="marker"
      :style="{ background: `color-mix(in oklab, ${color} 35%, transparent)`, scale: revealed ? '1 1' : '0 1', transitionDelay: `${delay}ms` }"
      aria-hidden="true"
    />
    <slot />
    <svg v-if="variant !== 'marker'" :class="[ui.stroke, variant === 'underline' ? 'inset-x-0 -bottom-1.5 h-2 w-full' : '-inset-x-2 -inset-y-1.5 h-[calc(100%+0.75rem)] w-[calc(100%+1rem)]']" data-part="stroke" :viewBox="variant === 'underline' ? '0 0 100 8' : '0 0 100 40'" preserveAspectRatio="none" aria-hidden="true">
      <path
        :d="variant === 'underline' ? 'M2 5 C 30 2, 70 7, 98 3' : 'M60 3 C 20 1, 2 10, 4 22 C 6 36, 70 40, 94 28 C 104 18, 86 2, 40 5'"
        fill="none"
        :stroke="color"
        stroke-width="2.5"
        stroke-linecap="round"
        vector-effect="non-scaling-stroke"
        pathLength="1"
        class="transition-[stroke-dashoffset] duration-[var(--duration-slow)] ease-[var(--ease-travel)] [stroke-dasharray:1] motion-reduce:transition-none"
        :style="{ strokeDashoffset: revealed ? 0 : 1, transitionDelay: `${delay}ms`, transitionDuration: variant === 'circle' ? 'calc(var(--duration-slow) * 2)' : undefined }"
      />
    </svg>
  </span>
</template>
