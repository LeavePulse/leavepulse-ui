<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The split pane's parts, for its `ui` prop, `lpConfig({ ui: { splitPane } })` and `[data-part]` CSS. */
export type SplitPanePart = "root" | "start" | "content" | "divider" | "line" | "grip" | "end"

/** Wording of LpSplitPane. */
export type SplitPaneLabels = {
  /** The divider's name for a screen reader. */
  divider: string
  /** The divider's right-click menu. */
  reset: string
  collapse: string
  expand: string
}
</script>

<script setup lang="ts">
/*
 * Two panes side by side (or one above the other) with a divider dragged
 * between them: a list and its detail, code and its preview, a log and the
 * filters on it. Nest one in a pane for three or more.
 *
 *   <LpSplitPane v-model="width" :min="20" :max="70" persist="mail">
 *     <template #start>…list…</template>
 *     <template #end>…message…</template>
 *   </LpSplitPane>
 *
 * - `v-model` is the start pane's share in percent; unbound, the pane keeps
 *   its own, from `defaultSize`. `persist` remembers it across visits.
 * - `min`/`max` bound the share. `collapsible` lets the start pane fold away:
 *   a double click on the divider or Enter on it folds it and brings it back
 *   to where it was; dragging below `min` snaps it shut too.
 * - The pane resists as it nears `min`: within the last `resistance` percent
 *   above it, a drag moves it ever less (each step gives e^-d/zone of the
 *   last), so it leans toward `min` without reaching it. Pulled past half of
 *   `min`, a collapsible pane lets go and folds away on a spring; dragging
 *   back out unfolds it the same way, under the same hand. Folding and
 *   unfolding play the kit's `close` / `open` sound.
 * - The divider is a separator to the keyboard: arrows step 2% (Shift 10%),
 *   Home/End go to the bounds. It follows the reading direction.
 * - `direction="vertical"` stacks the panes; the divider then runs across.
 */
import { computed, ref, useId, watch } from "vue"
import { clamp } from "../composables/clamp"
import { startPointerDrag } from "../composables/pointerDrag"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { usePersisted } from "../composables/usePersisted"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { nodeWindow } from "../composables/useView"
import { useSpring } from "../composables/useSpring"
import { useSound } from "../sound/useSound"
import { GROW_LINE } from "./growLine"

const props = withDefaults(
  defineProps<{
    direction?: "horizontal" | "vertical"
    /** The start pane's share when nothing is bound or remembered, in percent. */
    defaultSize?: number
    /** Smallest share of the start pane, in percent. */
    min?: number
    /** Largest share of the start pane, in percent. */
    max?: number
    /** The start pane may fold away (double click or Enter on the divider). */
    collapsible?: boolean
    /**
     * The soft zone above `min`, in percent of the whole, 0..30: a drag inside
     * it gives ever less ground, so `min` is felt before it is reached. 0 turns
     * the resistance off and the pane stops dead at `min`.
     */
    resistance?: number
    /** Remember the share under this key. */
    persist?: string
    disabled?: boolean
    labels?: Partial<SplitPaneLabels>
    /**
     * Classes for the parts: root, start (the first pane), content (the box
     * inside it that folds away), divider (the hairline between them), line
     * (the highlight that grows along the divider on hover, focus and drag),
     * grip (the handle on the divider), end (the second pane).
     */
    ui?: UiOverrides<SplitPanePart>
  }>(),
  { direction: "horizontal", defaultSize: 50, min: 10, max: 90, resistance: 8 },
)

const model = defineModel<number>()
const emit = defineEmits<{
  (e: "resize-start"): void
  (e: "resize-end", size: number): void
}>()

const labels = useLabels<SplitPaneLabels>(
  "splitPane",
  { divider: "Resize panes", reset: "Reset size", collapse: "Collapse", expand: "Expand" },
  () => props.labels,
)

const stored = usePersisted<number | null>(() => props.persist && `lp-split-pane:${props.persist}`, null, {
  validate: (v): v is number | null => v === null || (typeof v === "number" && v >= 0 && v <= 100),
})

const size = computed({
  get: () => model.value ?? stored.value ?? props.defaultSize,
  set(value: number) {
    const next = Math.round(value * 100) / 100
    model.value = next
    if (props.persist) stored.value = next
  },
})
const collapsed = computed(() => props.collapsible && size.value === 0)
/* Where an unfolded pane goes back to. */
const lastOpen = ref(Math.max(props.min, size.value || props.defaultSize))

const vertical = computed(() => props.direction === "vertical")
const root = ref<HTMLElement | null>(null)
const startId = useId()
const dragging = ref(false)

function isRtl() {
  const el = root.value
  return !!el && !vertical.value && nodeWindow(el).getComputedStyle(el).direction === "rtl"
}

/* How far past the fold point a folded pane must be dragged back out before it unfolds, so it does not flicker at the edge. */
const UNFOLD_SLACK = 1

/*
 * Diminishing returns near `min`: above `min + zone` the pane follows the
 * hand; inside the zone it is `min + zone * e^(-d / zone)`, d being how far
 * the hand is past the zone's edge. Same slope at the edge (no kink), and it
 * only ever approaches `min`.
 */
function resist(want: number): number {
  const zone = clamp(props.resistance, 0, Math.max(0, props.max - props.min))
  const edge = props.min + zone
  if (zone <= 0 || want >= edge) return want
  return props.min + zone * Math.exp(-(edge - want) / zone)
}

/* A share asked for by a drag, bounded; past half of `min` a collapsible pane lets go and folds. */
function settle(want: number): number {
  if (props.collapsible) {
    const foldAt = props.min / 2
    if (collapsed.value ? want < foldAt + UNFOLD_SLACK : want < foldAt) return 0
  }
  return clamp(resist(want), props.min, props.max)
}

const sound = useSound()
/* Only what a hand did: a model changed from outside folds in silence. */
function foldSound(prev: number, next: number) {
  if ((prev === 0) !== (next === 0)) sound.play(next === 0 ? "close" : "open")
}

/* Whether the last press dragged: two quick drags make a double click to the browser, which must not fold the pane. */
let pressMoved = false

function onPointerdown(event: PointerEvent) {
  if (props.disabled || event.button !== 0 || !root.value) return
  event.preventDefault()
  const x0 = event.clientX
  const y0 = event.clientY
  pressMoved = false
  dragging.value = true
  emit("resize-start")
  const rtl = isRtl()
  startPointerDrag(event, {
    cursor: vertical.value ? "row-resize" : "col-resize",
    move(e) {
      if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 3) pressMoved = true
      const box = root.value!.getBoundingClientRect()
      const span = vertical.value ? box.height : box.width
      if (!span) return
      const at = vertical.value ? e.clientY - box.top : rtl ? box.right - e.clientX : e.clientX - box.left
      const prev = size.value
      size.value = settle((at / span) * 100)
      foldSound(prev, size.value)
      if (size.value > 0) lastOpen.value = size.value
    },
    end() {
      dragging.value = false
      emit("resize-end", size.value)
    },
  })
}

function toggle() {
  if (!props.collapsible || props.disabled) return
  foldSound(size.value, collapsed.value ? lastOpen.value : 0)
  if (collapsed.value) size.value = lastOpen.value
  else {
    lastOpen.value = size.value
    size.value = 0
  }
}

function onKeydown(event: KeyboardEvent) {
  if (props.disabled) return
  const step = event.shiftKey ? 10 : 2
  const rtl = isRtl()
  const grow = vertical.value ? "ArrowDown" : rtl ? "ArrowLeft" : "ArrowRight"
  const shrink = vertical.value ? "ArrowUp" : rtl ? "ArrowRight" : "ArrowLeft"
  let next: number | null = null
  if (event.key === grow) next = clamp((collapsed.value ? 0 : size.value) + step, props.min, props.max)
  else if (event.key === shrink) next = props.collapsible && size.value <= props.min ? 0 : clamp(size.value - step, props.min, props.max)
  else if (event.key === "Home") next = props.collapsible ? 0 : props.min
  else if (event.key === "End") next = props.max
  else if (event.key === "Enter" && props.collapsible) {
    event.preventDefault()
    toggle()
    return
  }
  if (next === null) return
  event.preventDefault()
  foldSound(size.value, next)
  size.value = next
  if (next > 0) lastOpen.value = next
}

/*
 * The pane's drawn share runs on a spring. Under the hand it is set straight
 * (the divider stays under the pointer); a fold, an unfold, a key or the menu
 * springs it there, and a drag that catches a spring still moving chases it
 * instead of jumping. A fold snaps (bounce 30): the pane lets go once it is
 * pulled past what it would give, and it lands shut without a ring. Its content keeps the width it had open and
 * slides under the divider while it fades, instead of being squeezed into a
 * sliver and rewrapping on the way. Reduced motion lands every move at once.
 */
const FOLD_BOUNCE = 30
/* Going shut it lands against the wall with no ring: an overshoot past nothing would be clipped and read as a rebound. */
const shutting = ref(false)
const shown = useSpring(size.value, () => ({ bounce: shutting.value ? 0 : FOLD_BOUNCE }), () => (root.value ? nodeWindow(root.value) : undefined))
const folding = ref(false)
const openPx = ref<number | null>(null)
const startEl = ref<HTMLElement | null>(null)

const springMoving = () => Math.abs(shown.value.value - shown.target.value) > 0.01 || Math.abs(shown.velocity.value) > 0.5

watch(size, (next, prev) => {
  shutting.value = next === 0
  const crossing = (next === 0) !== (prev === 0)
  if (!crossing) {
    if (dragging.value && !springMoving()) shown.set(next)
    else void shown.to(next)
    return
  }
  if (root.value) {
    const box = root.value.getBoundingClientRect()
    const span = vertical.value ? box.height : box.width
    // Folding: the width it has now. Unfolding: the width it is going back to.
    const pane = startEl.value?.getBoundingClientRect()
    openPx.value = next === 0 ? (pane ? (vertical.value ? pane.height : pane.width) : null) : (span * next) / 100
  }
  folding.value = true
  void shown.to(next).then(() => {
    if (shown.target.value !== size.value || springMoving()) return
    folding.value = false
    if (!collapsed.value) openPx.value = null
  })
})

/* Inside the soft zone while a hand holds the divider: the grip says it is being held back. */
const resisting = computed(() => dragging.value && size.value > 0 && props.resistance > 0 && size.value < props.min + props.resistance - 0.01)

/* The divider's right-click menu: back to the default, and fold or unfold. */
const menu = computed<ContextMenuItemDef[]>(() =>
  props.disabled
    ? []
    : [
        {
          label: labels.value.reset,
          icon: "lucide:rotate-ccw",
          disabled: Math.abs(size.value - props.defaultSize) < 0.5,
          onSelect: () => {
            size.value = props.defaultSize
            lastOpen.value = props.defaultSize
          },
        },
        ...(props.collapsible
          ? [{ label: collapsed.value ? labels.value.expand : labels.value.collapse, icon: collapsed.value ? "lucide:panel-left-open" : "lucide:panel-left-close", onSelect: toggle }]
          : []),
      ],
)

// A fold's spring rings past zero; a pane narrower than nothing is nothing.
const startStyle = computed(() => ({ flexBasis: `${Math.max(0, shown.value.value)}%` }))
const contentStyle = computed(() => {
  const keep = (folding.value || collapsed.value) && openPx.value ? `${openPx.value}px` : undefined
  return {
    [vertical.value ? "minHeight" : "minWidth"]: keep,
    opacity: collapsed.value ? "0" : "1",
    // Out quickly as it folds; back in once there is room to read it.
    transition: collapsed.value
      ? "opacity var(--duration-fast) var(--ease-emphasized)"
      : "opacity var(--duration-medium) var(--ease-emphasized) var(--duration-fast)",
  }
})

const ui = useUi<SplitPanePart>(
  "splitPane",
  () => ({
    root: ["flex min-h-0 min-w-0 overflow-hidden", vertical.value ? "flex-col" : "flex-row"].join(" "),
    start: "min-h-0 min-w-0 shrink-0 grow-0",
    content: "h-full motion-reduce:!transition-none",
    divider:
      "group/divider relative z-[1] shrink-0 touch-none bg-line outline-none transition-[background-color,box-shadow] duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-ring",
    // The highlight grows out along the divider from its middle, where the grip
    // sits, the way LpLink's reveal underline grows (GROW_LINE), and folds back
    // into it on leave. Hover, keyboard focus and a held drag all draw it.
    // Each orientation spelled out whole: the consumer scans this file as text.
    line: [
      "pointer-events-none absolute inset-0 origin-center bg-brand",
      GROW_LINE.element,
      vertical.value
        ? dragging.value
          ? "scale-x-100"
          : props.disabled
            ? "scale-x-0"
            : "scale-x-0 group-hover/divider:scale-x-100 group-focus-visible/divider:scale-x-100"
        : dragging.value
          ? "scale-y-100"
          : props.disabled
            ? "scale-y-0"
            : "scale-y-0 group-hover/divider:scale-y-100 group-focus-visible/divider:scale-y-100",
    ].join(" "),
    grip: "pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-line bg-surface-raised opacity-0 shadow-sm transition-[opacity,scale] duration-[var(--duration-fast)] group-hover/divider:opacity-100 group-focus-visible/divider:opacity-100 group-focus-visible/divider:border-brand",
    end: "min-h-0 min-w-0 flex-1 overflow-auto",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div
    ref="root"
    data-part="root"
    v-bind="rest"
    :class="rootClass"
    data-lp-split-pane
    :data-dragging="dragging ? '' : undefined"
    :data-resisting="resisting ? '' : undefined"
    :data-collapsed="collapsed ? '' : undefined"
  >
    <div
      :id="startId"
      ref="startEl"
      :class="[ui.start, folding || collapsed ? 'overflow-hidden' : 'overflow-auto']"
      data-part="start"
      :style="startStyle"
      :inert="collapsed || undefined"
      data-lp-split-start
    >
      <div :class="ui.content" :style="contentStyle" data-part="content">
        <slot name="start" />
      </div>
    </div>
    <LpContextMenu :items="menu">
    <div
      role="separator"
      :tabindex="disabled ? -1 : 0"
      :aria-label="labels.divider"
      :aria-orientation="vertical ? 'horizontal' : 'vertical'"
      :aria-controls="startId"
      :aria-valuenow="Math.round(size)"
      :aria-valuemin="collapsible ? 0 : min"
      :aria-valuemax="max"
      :aria-disabled="disabled ? 'true' : undefined"
      data-part="divider"
      :class="[
        ui.divider,
        vertical ? 'h-px w-full' : 'h-full w-px',
        disabled ? '' : vertical ? 'cursor-row-resize' : 'cursor-col-resize',
        // Shut, the divider lies on the frame's own edge: its hairline would double that edge into a wider stripe.
        collapsed && !dragging ? 'bg-transparent' : '',
      ]"
      data-lp-split-divider
      @pointerdown="onPointerdown"
      @dblclick="!pressMoved && toggle()"
      @keydown="onKeydown"
    >
      <!-- A hit area wider than the hairline, and a grip that shows on hover and focus. -->
      <span class="absolute" :class="vertical ? '-inset-y-1.5 inset-x-0' : '-inset-x-1.5 inset-y-0'" aria-hidden="true" />
      <span data-part="line" :class="ui.line" aria-hidden="true" />
      <span
        data-part="grip"
        :class="[ui.grip, vertical ? 'h-1.5 w-8' : 'h-8 w-1.5', dragging ? 'scale-110 opacity-100' : '', resisting ? 'border-brand' : '']"
        aria-hidden="true"
      />
    </div>
    </LpContextMenu>
    <div :class="ui.end" data-lp-split-end data-part="end">
      <slot name="end" />
    </div>
  </div>
</template>
