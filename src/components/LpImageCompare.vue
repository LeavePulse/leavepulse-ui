<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The image compare's parts, for its `ui` prop, `lpConfig({ ui: { imageCompare } })` and `[data-part]` CSS. */
export type ImageComparePart = "root" | "before" | "after" | "image" | "caption" | "line" | "divider" | "rule" | "grip"

/** Wording of LpImageCompare. */
export type ImageCompareLabels = {
  before: string
  after: string
  /** The divider's name for a screen reader. */
  divider: string
  /** The right-click menu. */
  showBefore: string
  showAfter: string
  middle: string
}
</script>

<script setup lang="ts">
/*
 * Two pictures of the same thing, one over the other, split by a divider that
 * is dragged across: a theme before and after, a compressed image against
 * the original, a map from two dates.
 *
 *   <LpImageCompare before="/old.png" after="/new.png" class="aspect-video" />
 *
 * - A press anywhere moves the divider there and drags it; on a touch screen
 *   only a sideways drag does, so the page still scrolls under a finger.
 *   `hover` makes it follow a mouse without pressing.
 * - The divider is a slider to the keyboard: arrows step 5% (Shift 20%),
 *   Home/End go to the edges.
 * - The wheel: a sideways swipe or Shift + wheel over the picture moves the
 *   divider with the fingers; while the divider has focus a mouse notch
 *   steps it 5% (rolling down moves it right). At an edge, or a plain
 *   wheel over an unfocused picture, the page scrolls on.
 * - `v-model` is the divider's place, 0 (all after) to 1 (all before).
 * - The two corners say which side is which (`labels`); `#before`/`#after`
 *   slots take any content in place of an image (two renders of a chart).
 * - Follows the reading direction: "before" stays on the start side.
 * - The divider is soft: the grip stays under the finger while the line's ends
 *   follow it on a spring, so a quick drag bows the line (and the picture's
 *   edge with it) by up to 9px; a flick carries it on to the edge. Under
 *   reduced motion the line stays straight and nothing glides.
 */
import { computed, ref, watch } from "vue"
import { useResizeObserver } from "../composables/useResizeObserver"
import { useSpring } from "../composables/useSpring"
import { clamp } from "../composables/clamp"
import { useGesture } from "../composables/useGesture"
import { useWheelValue } from "../composables/useWheelValue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { nodeWindow } from "../composables/useView"
import { forwardContextMenu } from "../composables/menuRoot"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"

const props = withDefaults(
  defineProps<{
    before?: string
    after?: string
    beforeAlt?: string
    afterAlt?: string
    /** Follow a mouse over the picture without pressing. */
    hover?: boolean
    /** Hide the corner captions. */
    hideCaptions?: boolean
    labels?: Partial<ImageCompareLabels>
    /**
     * Classes per part: root, before and after (the two layers), image (each
     * picture), caption (the Before / After chips), line (the bowed divider's
     * drawing), divider (the slider), rule (the straight divider's line), grip
     * (the round handle).
     */
    ui?: UiOverrides<ImageComparePart>
  }>(),
  { hover: false, hideCaptions: false },
)

const position = defineModel<number>({ default: 0.5 })
const labels = useLabels<ImageCompareLabels>(
  "imageCompare",
  {
    before: "Before",
    after: "After",
    divider: "Divider between before and after",
    showBefore: "Show before",
    showAfter: "Show after",
    middle: "Split in the middle",
  },
  () => props.labels,
)

const root = ref<HTMLElement | null>(null)
const size = ref({ w: 0, h: 0 })
useResizeObserver(root, (_, el) => (size.value = { w: (el as HTMLElement).clientWidth, h: (el as HTMLElement).clientHeight }), { immediate: true })
const rtl = () => (root.value ? nodeWindow(root.value).getComputedStyle(root.value).direction === "rtl" : false)
const view = () => (root.value ? nodeWindow(root.value) : undefined)

/*
 * Two springs: the grip (where the divider is; it IS the model) and the line's
 * ends, which chase the grip (k 620, c 44: close to critical). A drag sets the
 * grip directly; a glide (keys, the menu, a flick) springs it. The model
 * follows the grip; a model changed from outside springs the grip to it.
 */
const knob = useSpring(position.value, { stiffness: 260, damping: 32 }, view)
const ends = useSpring(position.value, { stiffness: 620, damping: 44 }, view)
watch(knob.value, (v) => {
  position.value = v
  void ends.to(v)
})
// Only a change that did not come from the grip moves it (the app set the model).
watch(position, (v) => {
  if (Math.abs(v - knob.value.value) > 1e-6) void knob.to(v)
})

function shareAt(clientX: number) {
  const el = root.value
  if (!el) return null
  const box = el.getBoundingClientRect()
  if (!box.width) return null
  const share = (clientX - box.left) / box.width
  return clamp(rtl() ? 1 - share : share, 0, 1)
}
function placeAt(clientX: number) {
  const at = shareAt(clientX)
  if (at !== null) knob.set(at)
}
function glideTo(at: number, velocity?: number) {
  void knob.to(clamp(at, 0, 1), velocity === undefined ? undefined : { velocity })
}

/* A flick faster than this (share of the width per ms) carries the divider on to the edge it was thrown at. */
const FLICK = 0.0025
const gesture = useGesture(root, {
  axis: "x",
  threshold: 0,
  onPress(event) {
    // A finger waits to see which way it goes; a mouse or pen moves the divider at once.
    if (event.pointerType !== "touch") placeAt(event.clientX)
  },
  onDrag: (state) => placeAt(state.point.x),
  onDragEnd(state) {
    if (state.cancelled || !size.value.w) return
    const v = (state.velocity.x / size.value.w) * (rtl() ? -1 : 1) // share per ms
    if (Math.abs(v) > FLICK) glideTo(v > 0 ? 1 : 0, v * 1000)
  },
})

function onPointermove(event: PointerEvent) {
  if (props.hover && event.pointerType === "mouse" && !gesture.dragging.value) placeAt(event.clientX)
}

/* The wheel: in shares of the width, rightward (or down) toward "before"; mirrored in RTL for a sideways move. */
const onWheel = useWheelValue({
  enabled: () => !gesture.dragging.value,
  page: () => size.value.w,
  notchNeedsFocus: true,
  notch(dir) {
    const from = knob.target.value
    const next = clamp(from + dir * 0.05, 0, 1)
    if (next === from) return false
    glideTo(next)
    return true
  },
  pixels(delta, axis) {
    if (!size.value.w) return false
    const from = knob.target.value
    const next = clamp(from + ((axis === "x" && rtl() ? -1 : 1) * delta) / size.value.w, 0, 1)
    if (next === from) return false
    knob.set(next)
    return true
  },
})

function onKeydown(event: KeyboardEvent) {
  const el = event.currentTarget as HTMLElement
  const rtl = nodeWindow(el).getComputedStyle(el).direction === "rtl"
  const step = event.shiftKey ? 0.2 : 0.05
  const forward: Record<string, number> = {
    ArrowRight: rtl ? -step : step,
    ArrowLeft: rtl ? step : -step,
    ArrowUp: step,
    ArrowDown: -step,
    // A page at a time, as a slider takes it.
    PageUp: 0.2,
    PageDown: -0.2,
  }
  let next: number
  if (event.key in forward) next = knob.target.value + forward[event.key]!
  else if (event.key === "Home") next = 0
  else if (event.key === "End") next = 1
  else return
  event.preventDefault()
  // Keys glide, so a held arrow walks the divider rather than jumping it.
  glideTo(next)
}

const percent = computed(() => `${(knob.value.value * 100).toFixed(2)}%`)

/*
 * The line, in the box's own pixels (start side on the left; RTL mirrors it):
 * a quadratic from the top end to the bottom end through the grip, so it bows
 * toward where the grip went. The "after" layer is clipped along the same
 * curve, so the picture's edge bends with the line.
 */
const curve = computed(() => {
  const { w, h } = size.value
  if (!w || !h) return null
  const flip = rtl()
  const px = (share: number) => (flip ? 1 - share : share) * w
  const x = px(knob.value.value)
  const bend = clamp((x - px(ends.value.value)) * 0.5, -9, 9)
  const line = `M ${x - bend} 0 Q ${x + bend} ${h / 2} ${x - bend} ${h}`
  // "After" lies on the end side of the line: right in LTR, left in RTL.
  const edge = flip ? 0 : w
  return { line, clip: `path("${line} L ${edge} ${h} L ${edge} 0 Z")`, x }
})
const afterClip = computed(() => (curve.value ? { clipPath: curve.value.clip } : { "--lp-split": percent.value }))
const menu = computed<ContextMenuItemDef[]>(() => [
  { label: labels.value.showBefore, selected: position.value === 1, onSelect: () => glideTo(1) },
  { label: labels.value.showAfter, selected: position.value === 0, onSelect: () => glideTo(0) },
  { label: labels.value.middle, icon: "lucide:columns-2", separatorBefore: true, disabled: Math.abs(position.value - 0.5) < 0.005, onSelect: () => glideTo(0.5) },
])

const ui = useUi<ImageComparePart>(
  "imageCompare",
  () => ({
    root: "group/compare relative isolate select-none overflow-hidden rounded-card bg-surface-soft touch-pan-y",
    before: "absolute inset-0",
    after: "absolute inset-0",
    image: "size-full object-cover",
    caption: "pointer-events-none absolute top-3 rounded-full bg-black/55 px-2 py-0.5 text-xs font-medium text-white backdrop-blur-sm transition-opacity duration-[var(--duration-fast)]",
    line: "pointer-events-none absolute inset-0 z-10 size-full overflow-visible",
    divider: "absolute inset-y-0 z-10 w-0 outline-none",
    rule: "absolute inset-y-0 -start-px w-0.5 bg-white/90 shadow-[0_0_10px_rgb(0_0_0/0.45)]",
    grip: "absolute top-1/2 start-0 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/70 bg-black/45 text-white shadow-lg backdrop-blur-md transition-[scale] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] group-active/compare:scale-90 rtl:translate-x-1/2 [:focus-visible>&]:ring-2 [:focus-visible>&]:ring-ring",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div
    ref="root"
    v-bind="rest"
    :class="[rootClass, gesture.dragging.value ? 'cursor-grabbing' : 'cursor-ew-resize']"
    data-lp-image-compare
    data-part="root"
    @pointermove="onPointermove"
    @wheel="onWheel"
   @contextmenu="forwardContextMenu">
    <!-- The menu inside the root, so the component stays one element (a Transition, v-show and $el work on it). -->
    <LpContextMenu :items="menu">
    <div class="contents">
    <div :class="ui.before" data-part="before">
      <slot name="before">
        <img v-if="before" :src="before" :alt="beforeAlt ?? labels.before" :class="ui.image" draggable="false" data-part="image" />
      </slot>
    </div>
    <div data-part="after" :class="[ui.after, curve ? '' : '[clip-path:inset(0_0_0_var(--lp-split))] rtl:[clip-path:inset(0_var(--lp-split)_0_0)]']" :style="afterClip">
      <slot name="after">
        <img v-if="after" :src="after" :alt="afterAlt ?? labels.after" :class="ui.image" draggable="false" data-part="image" />
      </slot>
    </div>

    <!-- Overlays, so they stay put and fade when `hideCaptions` is switched,
         the same way they fade as the divider runs over them. -->
    <span :class="[ui.caption, 'start-3', hideCaptions || position < 0.12 ? 'opacity-0' : '']" aria-hidden="true" data-part="caption">{{ labels.before }}</span>
    <span :class="[ui.caption, 'end-3', hideCaptions || position > 0.88 ? 'opacity-0' : '']" aria-hidden="true" data-part="caption">{{ labels.after }}</span>

    <!-- The line itself, drawn so it can bow; the grip and the slider sit on it. -->
    <svg v-if="curve" :class="ui.line" aria-hidden="true" data-part="line">
      <path :d="curve.line" fill="none" stroke="rgb(255 255 255 / 0.9)" stroke-width="2" style="filter: drop-shadow(0 0 5px rgb(0 0 0 / 0.45))" />
    </svg>
    <!-- The divider: a grip, the slider a keyboard moves. -->
    <div
      role="slider"
      tabindex="0"
      :aria-label="labels.divider"
      :aria-valuemin="0"
      :aria-valuemax="100"
      :aria-valuenow="Math.round(position * 100)"
      :aria-valuetext="`${labels.before} ${Math.round(position * 100)}%`"
      :class="ui.divider"
      data-part="divider"
      :style="{ insetInlineStart: percent }"
      data-lp-compare-divider
      @keydown="onKeydown"
    >
      <span v-if="!curve" :class="ui.rule" aria-hidden="true" data-part="rule" />
      <span
        :class="ui.grip"
        aria-hidden="true"
        data-part="grip"
      >
        <LpIcon name="lucide:chevrons-left-right" :size="16" />
      </span>
    </div>
      </div>
    </LpContextMenu>
  </div>
</template>
