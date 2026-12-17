<script lang="ts">
/** The animated beam's parts, for its `ui` prop, `lpConfig({ ui: { animatedBeam } })` and `[data-part]` CSS. */
export type AnimatedBeamPart = "root" | "canvas" | "line" | "pulse"

// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** One connection of LpAnimatedBeam: from one element to another, by their `data-beam` names. */
export interface Beam {
  from: string
  to: string
  /** Bend, px: the curve bows up (negative) or down (positive). */
  curve?: number
  reverse?: boolean
  /** A kit tone or any CSS colour for the pulse. */
  tone?: string
}
</script>

<script setup lang="ts">
/*
 * Lines between boxes with a light running along them: "how it works" on a
 * landing page (server → agent → panel → Discord). LpTopologyCanvas is the
 * real, interactive map; this is a picture of the idea.
 *
 *   <LpAnimatedBeam :beams="[{ from: 'server', to: 'panel' }]">
 *     <div data-beam="server">…</div> … <div data-beam="panel">…</div>
 *   </LpAnimatedBeam>
 *
 * - Lay the boxes out in the slot as you like; mark each end with `data-beam`.
 *   The lines follow them when the layout changes size.
 * - Decoration only (hidden from screen readers); under reduced motion the
 *   lines stay and the light does not run.
 */
import { useAmbientLoop } from "../composables/ambient"
import { onBeforeUnmount, onMounted, ref } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useResizeObserver } from "../composables/useResizeObserver"
import { toneColor } from "./tone"

const props = withDefaults(
  defineProps<{
    beams: Beam[]
    duration?: number
    /** Class overrides per part: root, canvas (the svg the lines are drawn on), line (the still track of a beam), pulse (the light running along it). */
    ui?: UiOverrides<AnimatedBeamPart>
  }>(),
  { duration: 3 },
)
const root = ref<HTMLElement | null>(null)
const paths = ref<{ d: string; key: string; color: string; reverse: boolean; delay: number }[]>([])
const size = ref({ w: 0, h: 0 })

function layout() {
  const host = root.value
  if (!host) return
  const box = host.getBoundingClientRect()
  size.value = { w: box.width, h: box.height }
  const centre = (name: string) => {
    const el = host.querySelector<HTMLElement>(`[data-beam="${name}"]`)
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 }
  }
  paths.value = props.beams.flatMap((b, i) => {
    const a = centre(b.from)
    const c = centre(b.to)
    if (!a || !c) return []
    const mx = (a.x + c.x) / 2
    const my = (a.y + c.y) / 2 + (b.curve ?? 0)
    const color = toneColor(b.tone)
    return [{ d: `M ${a.x} ${a.y} Q ${mx} ${my} ${c.x} ${c.y}`, key: `${b.from}-${b.to}-${i}`, color, reverse: !!b.reverse, delay: i * 0.4 }]
  })
}
useResizeObserver(root, layout)
/* An end can move without the root changing size (a box growing inside it): watch the ends too. */
let ends: ResizeObserver | undefined
onMounted(() => {
  const host = root.value
  const RO = host?.ownerDocument.defaultView?.ResizeObserver
  if (!host || !RO) return
  ends = new RO(() => layout())
  host.querySelectorAll("[data-beam]").forEach((el) => ends!.observe(el))
})
onBeforeUnmount(() => ends?.disconnect())
onMounted(() => requestAnimationFrame(layout))

const ui = useUi<AnimatedBeamPart>(
  "animatedBeam",
  () => ({
    root: "relative isolate",
    canvas: "pointer-events-none absolute inset-0 -z-[1] overflow-visible",
    line: "",
    pulse: "lp-beam",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

// The pulses run only on screen and while the window is not idle: each one repaints its path every frame.
const { attrs: loop } = useAmbientLoop({ el: root })
</script>

<template>
  <div ref="root" v-bind="rest" :class="rootClass" data-lp-animated-beam data-part="root">
    <svg :class="ui.canvas" data-part="canvas" v-bind="loop" :width="size.w" :height="size.h" aria-hidden="true">
      <g v-for="p in paths" :key="p.key">
        <path :d="p.d" :class="ui.line" data-part="line" fill="none" stroke="var(--color-line-strong)" stroke-width="1.5" />
        <path
          :d="p.d"
          fill="none"
          :stroke="p.color"
          stroke-width="2"
          stroke-linecap="round"
          pathLength="100"
          :class="ui.pulse"
          data-part="pulse"
          :style="{ animationDuration: `${duration}s`, animationDelay: `${p.delay}s`, animationDirection: p.reverse ? 'reverse' : 'normal', filter: `drop-shadow(0 0 4px ${p.color})` }"
        />
      </g>
    </svg>
    <slot />
  </div>
</template>

<style>
.lp-beam {
  stroke-dasharray: 18 82;
  animation: lp-beam-run 3s linear infinite;
}
@keyframes lp-beam-run {
  from {
    stroke-dashoffset: 100;
  }
  to {
    stroke-dashoffset: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .lp-beam {
    animation: none;
    stroke-dasharray: none;
    opacity: 0.4;
  }
}
</style>
