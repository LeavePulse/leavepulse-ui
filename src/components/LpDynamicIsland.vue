<script lang="ts">
/** The dynamic island's parts, for its `ui` prop, `lpConfig({ ui: { dynamicIsland } })` and `[data-part]` CSS. */
export type DynamicIslandPart = "root" | "content"

// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * A small pill that grows into whatever is going on and shrinks back when it
 * is over: an upload's progress, a call, a timer, "deployed". It keeps one
 * place on screen for live activity instead of a toast per event.
 *
 *   <LpDynamicIsland :view="state">
 *     <template #idle>…</template>
 *     <template #upload>…progress…</template>
 *     <template #done>…</template>
 *   </LpDynamicIsland>
 *
 * - `view` names the slot shown. The pill takes that content's own size.
 * - The morph is ONE spring running 0 → 1 (`bounce` 0..100, 40 by default: a
 *   visible but single overshoot). Width, height, corner and the incoming
 *   content's fade, blur and rise are all read off that one value, so they
 *   can never drift apart. A size change mid-move starts the next morph from
 *   where the pill is, not from where it was headed.
 * - The "life" is apart from it: a brief, uniform scale swell on its own
 *   linear clock as a view arrives. Uniform, so the corner keeps its shape;
 *   the corner itself only moves between the two views' radii, never past.
 * - The radius is published as `--lp-island-radius` (and the morph as
 *   `--lp-island-morph`, 0..1): an inner cover or button keeps the corners
 *   concentric with `calc(var(--lp-island-radius) - <its inset>)`.
 * - `tone` black (default) or white.
 * - A view of `null` or one with no slot collapses it to the bare pill.
 * - A screen reader hears each new view once, as it arrives (its text then),
 *   not every change inside it (an upload's percent). The content is the
 *   app's: buttons in it work, and Tab reaches them, as anywhere.
 * - Under reduced motion it changes size at once, with no swell.
 */
import LpLiveRegion from "./LpLiveRegion.vue"
import { useAnnounce } from "../composables/useAnnounce"
import { computed, nextTick, onBeforeUnmount, ref, useSlots, watch } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useResizeObserver } from "../composables/useResizeObserver"
import { useSpring } from "../composables/useSpring"
import { prefersReducedMotion } from "../composables/easing"
import { clamp } from "../composables/clamp"
import { nodeWindow } from "../composables/realm"

const props = withDefaults(
  defineProps<{
    /** The slot to show; null or a missing one is the bare pill. */
    view?: string | null
    /** The bare pill's size, px. */
    idleWidth?: number
    idleHeight?: number
    /** 0..100: how far the morph rings past its size before it settles (40: one visible overshoot; 0 none). */
    bounce?: number
    /** The pill's colour: black (default) or white. */
    tone?: "black" | "white"
    /** Class overrides per part: root (the pill), content (the box around the shown view). */
    ui?: UiOverrides<DynamicIslandPart>
  }>(),
  { view: null, idleWidth: 120, idleHeight: 34, bounce: 40, tone: "black" },
)

const slots = useSlots()
const current = computed(() => (props.view && slots[props.view] ? props.view : null))

const root = ref<HTMLElement | null>(null)
const inner = ref<HTMLElement | null>(null)
/* The view coming in is the one measured; the one leaving lets go of nothing. */
const keepInner = (el: unknown) => {
  if (el) inner.value = el as HTMLElement
}
/* A size counts only for the view it was measured on, so a new view never heads for the old one's size first. */
const size = ref<{ w: number; h: number; view: string } | null>(null)
useResizeObserver(
  inner,
  (_, el) => {
    const box = el as HTMLElement
    size.value = { w: box.offsetWidth, h: box.offsetHeight, view: box.dataset.view ?? "" }
  },
  { immediate: true },
)

type Box = { w: number; h: number; r: number }
/* A short pill is fully round; a tall card keeps a generous, not a half-height, corner. */
const boxOf = (w: number, h: number): Box => ({ w, h, r: Math.min(h / 2, 28) })
const target = computed<Box | null>(() => {
  if (!current.value) return boxOf(props.idleWidth, props.idleHeight)
  return size.value && size.value.view === current.value ? boxOf(size.value.w, size.value.h) : null
})

const view = () => (root.value ? nodeWindow(root.value) : undefined)
const morph = useSpring(1, () => ({ bounce: props.bounce }), view)
let from: Box = target.value ?? boxOf(props.idleWidth, props.idleHeight)
const to = ref<Box>(from)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

const shown = computed<Box>(() => {
  const p = morph.value.value
  const end = to.value
  // Width and height ride the spring past their mark; the corner only travels between the two radii.
  return { w: lerp(from.w, end.w, p), h: lerp(from.h, end.h, p), r: lerp(from.r, end.r, clamp(p, 0, 1)) }
})

/* The incoming content: hidden at the start of its view's morph, in by the time the box has mostly arrived. */
let revealing = false
let revealFloor = 1
const reveal = computed(() => {
  const p = morph.value.value
  return revealing ? Math.max(revealFloor, clamp((p - 0.2) / 0.55, 0, 1)) : 1
})
let viewChanged = false
watch(current, () => {
  viewChanged = true
})

watch(target, (next) => {
  if (!next) return
  const now = shown.value
  if (viewChanged) {
    viewChanged = false
    revealing = !!current.value
    revealFloor = 0
    swell()
  } else revealFloor = reveal.value
  from = now
  to.value = next
  morph.set(0)
  void morph.to(1).then(() => {
    if (morph.target.value === 1) revealing = false
  })
})

/* The swell: up and back on a straight clock, apart from the spring. */
const SWELL_MS = 340
const SWELL = 0.04
const scale = ref(1)
let swellFrame = 0
function swell() {
  const w = view()
  if (!w || prefersReducedMotion(w)) return
  if (swellFrame) w.cancelAnimationFrame(swellFrame)
  const start = w.performance.now()
  const tick = (now: number) => {
    const t = (now - start) / SWELL_MS
    if (t >= 1) {
      scale.value = 1
      swellFrame = 0
      return
    }
    scale.value = 1 + SWELL * Math.sin(Math.PI * t)
    swellFrame = w.requestAnimationFrame(tick)
  }
  swellFrame = w.requestAnimationFrame(tick)
}
onBeforeUnmount(() => {
  if (swellFrame) view()?.cancelAnimationFrame(swellFrame)
})

const boxStyle = computed(() => {
  const b = shown.value
  return {
    width: `${Math.max(0, b.w)}px`,
    height: `${Math.max(0, b.h)}px`,
    borderRadius: `${b.r}px`,
    scale: scale.value === 1 ? undefined : String(scale.value),
    "--lp-island-radius": `${b.r}px`,
    "--lp-island-morph": String(morph.value.value),
  }
})
const contentStyle = computed(() => {
  const o = reveal.value
  if (o >= 1) return undefined
  return { opacity: String(o), filter: `blur(${(1 - o) * 4}px)`, scale: String(0.94 + 0.06 * o), translate: `0 ${(1 - o) * 4}px` }
})

/* Said once per view, from the view's text as it first shows. */
const said = useAnnounce()
watch(current, async (next) => {
  await nextTick()
  said.say(next ? (inner.value?.textContent ?? "").replace(/\s+/g, " ").trim() : "")
})

const ui = useUi<DynamicIslandPart>(
  "dynamicIsland",
  () => ({
    root:
      props.tone === "white"
        ? "relative overflow-hidden bg-white text-black shadow-panel ring-1 ring-black/10"
        : "relative overflow-hidden bg-[oklch(0.16_0_0)] text-white shadow-panel ring-1 ring-white/10",
    content: "w-max max-w-[min(32rem,calc(100vw-2rem))] origin-top",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div
    ref="root"
    v-bind="rest"
    :class="rootClass"
    :style="boxStyle"
    data-lp-dynamic-island
    data-part="root"
    :data-view="current ?? 'idle'"
    :data-tone="tone"
  >
    <!-- Measured at its natural size, laid over the top-left so the pill can grow toward it. -->
    <Transition
      leave-active-class="absolute left-0 top-0 transition-[opacity,filter,scale] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      leave-to-class="opacity-0 blur-sm scale-95"
    >
      <div
        v-if="current"
        :key="current"
        :ref="keepInner"
        :data-view="current"
        :class="ui.content"
        data-part="content"
        :style="contentStyle"
      >
        <slot :name="current" />
      </div>
    </Transition>
    <LpLiveRegion :text="said.text" />
  </div>
</template>
