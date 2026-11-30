<script lang="ts">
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
import { useReveal } from "../composables/useReveal"
import { toneLook } from "./tone"

const props = withDefaults(defineProps<{ variant?: "marker" | "underline" | "circle"; tone?: string; delay?: number }>(), { variant: "marker", tone: "brand", delay: 150 })
const { el, revealed } = useReveal({ threshold: 0.6 })
const color = computed(() => toneLook(props.tone, "brand").color)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => "relative isolate inline-block whitespace-nowrap")
</script>

<template>
  <span ref="el" v-bind="rest" :class="rootClass" :data-drawn="revealed ? '' : undefined" data-lp-highlight :data-variant="variant">
    <span
      v-if="variant === 'marker'"
      class="absolute inset-x-[-0.15em] bottom-[0.05em] top-[0.45em] -z-[1] origin-left rounded-[0.2em] transition-[scale] duration-[var(--duration-slow)] ease-[var(--ease-travel)] motion-reduce:transition-none rtl:origin-right"
      :style="{ background: `color-mix(in oklab, ${color} 35%, transparent)`, scale: revealed ? '1 1' : '0 1', transitionDelay: `${delay}ms` }"
      aria-hidden="true"
    />
    <slot />
    <svg v-if="variant !== 'marker'" class="pointer-events-none absolute overflow-visible" :class="variant === 'underline' ? 'inset-x-0 -bottom-1.5 h-2 w-full' : '-inset-x-2 -inset-y-1.5 h-[calc(100%+0.75rem)] w-[calc(100%+1rem)]'" :viewBox="variant === 'underline' ? '0 0 100 8' : '0 0 100 40'" preserveAspectRatio="none" aria-hidden="true">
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
