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
import { paced } from "../composables/motionLevel"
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
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus } from "./menuItems"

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
    /** Whether the island shows its larger view (v-model:expanded): the right-click menu then offers Expand or Collapse, and the app picks the view. */
    expanded?: boolean
    /**
     * The right-click menu (also Shift+F10 / the menu key inside it): Expand
     * or Collapse with `v-model:expanded`, and Dismiss while a view shows
     * (back to the bare pill: `update:view` with null, and `dismiss`). False
     * leaves the browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the island's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { view: null, idleWidth: 120, idleHeight: 34, bounce: 40, tone: "black", expanded: undefined, menu: true },
)

const emit = defineEmits<{
  (e: "update:expanded", expanded: boolean): void
  (e: "update:view", view: string | null): void
  /** Dismissed from the menu. */
  (e: "dismiss"): void
}>()

/* Loaded on the first right-click; an island with nothing to offer keeps the browser's menu. */
const islandMenu = useMenuHost(
  () => props.expanded !== undefined || !!current.value || !!props.menuItems?.length,
  (items) => {
    const l = items.labels.value
    return joinMenus(
      props.expanded === undefined
        ? []
        : [
            props.expanded
              ? { label: l.collapse, icon: "lucide:chevrons-down-up", onSelect: () => emit("update:expanded", false) }
              : { label: l.expand, icon: "lucide:chevrons-up-down", onSelect: () => emit("update:expanded", true) },
          ],
      current.value
        ? [
            {
              label: l.dismiss,
              icon: "lucide:x",
              onSelect: () => {
                emit("update:view", null)
                emit("dismiss")
              },
            },
          ]
        : [],
      props.menuItems,
    )
  },
  { enabled: () => props.menu },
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

/*
 * The incoming view stays hidden until the outgoing one has gone, then comes
 * in out of a blur on the kit's clock (the Transition in the template). Tied
 * to the spring's progress it showed in a frame or two, on top of the old view
 * still fading in the same spot, which read as a jump.
 */
let viewChanged = false
watch(current, () => {
  viewChanged = true
})

watch(target, (next) => {
  if (!next) return
  const now = shown.value
  if (viewChanged) {
    viewChanged = false
    swell()
  }
  from = now
  to.value = next
  morph.set(0)
  void morph.to(1)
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
    const t = (now - start) / paced(SWELL_MS)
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
    @contextmenu="islandMenu.onContextMenu"
  >
    <!-- Measured at its natural size, laid over the top-left so the pill can grow toward it. -->
    <Transition
      enter-active-class="transition-[opacity,filter,scale,translate] duration-[var(--duration-medium)] delay-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none motion-reduce:delay-0"
      enter-from-class="opacity-0 blur-sm scale-95 translate-y-1"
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
      >
        <slot :name="current" />
      </div>
    </Transition>
    <LpLiveRegion :text="said.text" />
    <LazyMenu v-if="islandMenu.wanted.value" v-bind="islandMenu.props" />
  </div>
</template>
