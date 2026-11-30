<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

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
 * - `v-model` is the divider's place, 0 (all after) to 1 (all before).
 * - The two corners say which side is which (`labels`); `#before`/`#after`
 *   slots take any content in place of an image (two renders of a chart).
 * - Follows the reading direction: "before" stays on the start side.
 */
import { computed, onMounted, ref } from "vue"
import { clamp } from "../composables/clamp"
import { useGesture } from "../composables/useGesture"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { nodeWindow } from "../composables/useView"
import { durationToken } from "../composables/easing"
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

function placeAt(clientX: number) {
  const el = root.value
  if (!el) return
  const box = el.getBoundingClientRect()
  if (!box.width) return
  const rtl = nodeWindow(el).getComputedStyle(el).direction === "rtl"
  const share = (clientX - box.left) / box.width
  position.value = clamp(rtl ? 1 - share : share, 0, 1)
}

const gesture = useGesture(root, {
  axis: "x",
  threshold: 0,
  onPress(event) {
    // A finger waits to see which way it goes; a mouse or pen moves the divider at once.
    if (event.pointerType !== "touch") placeAt(event.clientX)
  },
  onDrag: (state) => placeAt(state.point.x),
})

function onPointermove(event: PointerEvent) {
  if (props.hover && event.pointerType === "mouse" && !gesture.dragging.value) placeAt(event.clientX)
}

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
  if (event.key in forward) next = position.value + forward[event.key]!
  else if (event.key === "Home") next = 0
  else if (event.key === "End") next = 1
  else return
  event.preventDefault()
  position.value = clamp(next, 0, 1)
}

const percent = computed(() => `${(position.value * 100).toFixed(2)}%`)
/* The "after" layer shows past the divider: clipped from the start side up to
   it. The side is the CSS's to pick (rtl: variant), so a direction switched at
   runtime, by a language change, is followed at once. */
const afterClip = computed(() => ({ "--lp-split": percent.value }))

/* The right-click menu: all of one side, or back to the middle, gliding there. */
const gliding = ref(false)
let glideTimer = 0
function glideTo(at: number) {
  gliding.value = true
  position.value = at
  window.clearTimeout(glideTimer)
  glideTimer = window.setTimeout(() => (gliding.value = false), durationToken("duration-slow", 320, root.value ?? undefined) + 30)
}
const menu = computed<ContextMenuItemDef[]>(() => [
  { label: labels.value.showBefore, selected: position.value === 1, onSelect: () => glideTo(1) },
  { label: labels.value.showAfter, selected: position.value === 0, onSelect: () => glideTo(0) },
  { label: labels.value.middle, icon: "lucide:columns-2", separatorBefore: true, disabled: Math.abs(position.value - 0.5) < 0.005, onSelect: () => glideTo(0.5) },
])
/* Only a glide is eased; a drag follows the pointer exactly. */
const glideClass = computed(() =>
  gliding.value ? "transition-[clip-path,inset-inline-start] duration-[var(--duration-slow)] ease-[var(--ease-travel)] motion-reduce:transition-none" : "",
)

const { class: rootClass, attrs: rest } = useMergedAttrs(
  () => "group/compare relative isolate select-none overflow-hidden rounded-card bg-surface-soft touch-pan-y",
)
</script>

<template>
  <div
    ref="root"
    v-bind="rest"
    :class="[rootClass, gesture.dragging.value ? 'cursor-grabbing' : 'cursor-ew-resize']"
    data-lp-image-compare
    @pointermove="onPointermove"
   @contextmenu="forwardContextMenu">
    <!-- The menu inside the root, so the component stays one element (a Transition, v-show and $el work on it). -->
    <LpContextMenu :items="menu">
    <div class="contents">
    <div class="absolute inset-0">
      <slot name="before">
        <img v-if="before" :src="before" :alt="beforeAlt ?? labels.before" class="size-full object-cover" draggable="false" />
      </slot>
    </div>
    <div class="absolute inset-0 [clip-path:inset(0_0_0_var(--lp-split))] rtl:[clip-path:inset(0_var(--lp-split)_0_0)]" :class="glideClass" :style="afterClip">
      <slot name="after">
        <img v-if="after" :src="after" :alt="afterAlt ?? labels.after" class="size-full object-cover" draggable="false" />
      </slot>
    </div>

    <template v-if="!hideCaptions">
      <span class="pointer-events-none absolute top-3 start-3 rounded-full bg-black/55 px-2 py-0.5 text-xs font-medium text-white backdrop-blur-sm transition-opacity duration-[var(--duration-fast)]" :class="position < 0.12 ? 'opacity-0' : ''" aria-hidden="true">{{ labels.before }}</span>
      <span class="pointer-events-none absolute top-3 end-3 rounded-full bg-black/55 px-2 py-0.5 text-xs font-medium text-white backdrop-blur-sm transition-opacity duration-[var(--duration-fast)]" :class="position > 0.88 ? 'opacity-0' : ''" aria-hidden="true">{{ labels.after }}</span>
    </template>

    <!-- The divider: a hairline with a grip, the slider a keyboard moves. -->
    <div
      role="slider"
      tabindex="0"
      :aria-label="labels.divider"
      :aria-valuemin="0"
      :aria-valuemax="100"
      :aria-valuenow="Math.round(position * 100)"
      :aria-valuetext="`${labels.before} ${Math.round(position * 100)}%`"
      class="absolute inset-y-0 z-10 w-0 outline-none"
      :class="glideClass"
      :style="{ insetInlineStart: percent }"
      data-lp-compare-divider
      @keydown="onKeydown"
    >
      <span class="absolute inset-y-0 -start-px w-0.5 bg-white/90 shadow-[0_0_10px_rgb(0_0_0/0.45)]" aria-hidden="true" />
      <span
        class="absolute top-1/2 start-0 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/70 bg-black/45 text-white shadow-lg backdrop-blur-md transition-[scale] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] group-active/compare:scale-90 rtl:translate-x-1/2 [:focus-visible>&]:ring-2 [:focus-visible>&]:ring-ring"
        aria-hidden="true"
      >
        <LpIcon name="lucide:chevrons-left-right" :size="16" />
      </span>
    </div>
      </div>
    </LpContextMenu>
  </div>
</template>
