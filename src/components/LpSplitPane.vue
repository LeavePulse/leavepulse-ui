<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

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
 * - The divider is a separator to the keyboard: arrows step 2% (Shift 10%),
 *   Home/End go to the bounds. It follows the reading direction.
 * - `direction="vertical"` stacks the panes; the divider then runs across.
 */
import { computed, onBeforeUnmount, ref, useId, watch } from "vue"
import { clamp } from "../composables/clamp"
import { startPointerDrag } from "../composables/pointerDrag"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { usePersisted } from "../composables/usePersisted"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { durationToken } from "../composables/easing"
import { nodeWindow } from "../composables/useView"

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
    /** Remember the share under this key. */
    persist?: string
    disabled?: boolean
    labels?: Partial<SplitPaneLabels>
  }>(),
  { direction: "horizontal", defaultSize: 50, min: 10, max: 90 },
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

/* A share asked for, bounded; below `min` a collapsible pane snaps shut. */
function settle(want: number): number {
  if (props.collapsible && want < props.min / 2) return 0
  return clamp(want, props.min, props.max)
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
      size.value = settle((at / span) * 100)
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
  size.value = next
  if (next > 0) lastOpen.value = next
}

/*
 * Folding and unfolding glide, a drag's snap shut included, on the slow step
 * and the travel curve: the pane crosses its whole width and the eye follows
 * it, the way a drawer slides. Its content keeps the width it had
 * open and slides under the divider while it fades, instead of being squeezed
 * into a sliver and rewrapping on the way.
 */
const folding = ref(false)
const openPx = ref<number | null>(null)
const startEl = ref<HTMLElement | null>(null)
let foldTimer = 0
onBeforeUnmount(() => window.clearTimeout(foldTimer))
watch(size, (next, prev) => {
  if ((next === 0) === (prev === 0) || !root.value) return
  const box = root.value.getBoundingClientRect()
  const span = vertical.value ? box.height : box.width
  // Folding: the width it has now. Unfolding: the width it is going back to.
  const pane = startEl.value?.getBoundingClientRect()
  openPx.value = next === 0 ? (pane ? (vertical.value ? pane.height : pane.width) : null) : (span * next) / 100
  folding.value = true
  window.clearTimeout(foldTimer)
  foldTimer = window.setTimeout(() => {
    folding.value = false
    if (!collapsed.value) openPx.value = null
  }, durationToken("duration-slow", 320, root.value) + 40)
})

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

const startStyle = computed(() => ({ flexBasis: `${size.value}%` }))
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

const { class: rootClass, attrs: rest } = useMergedAttrs(() =>
  ["flex min-h-0 min-w-0 overflow-hidden", vertical.value ? "flex-col" : "flex-row"].join(" "),
)
</script>

<template>
  <div ref="root" v-bind="rest" :class="rootClass" data-lp-split-pane :data-dragging="dragging ? '' : undefined">
    <div
      :id="startId"
      ref="startEl"
      class="min-h-0 min-w-0 shrink-0 grow-0"
      :class="[
        // Timing only with the property: a duration alone transitions everything, and the pane would trail a drag.
        folding
          ? 'overflow-hidden transition-[flex-basis] duration-[var(--duration-slow)] ease-[var(--ease-travel)] motion-reduce:transition-none'
          : dragging
            ? 'overflow-auto'
            : 'overflow-auto transition-[flex-basis] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none',
        collapsed ? 'overflow-hidden' : '',
      ]"
      :style="startStyle"
      :inert="collapsed || undefined"
      data-lp-split-start
    >
      <div class="h-full motion-reduce:!transition-none" :style="contentStyle">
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
      class="group/divider relative z-[1] shrink-0 touch-none bg-line outline-none transition-[background-color,box-shadow] duration-[var(--duration-fast)] focus-visible:bg-brand focus-visible:ring-2 focus-visible:ring-ring"
      :class="[
        vertical ? 'h-px w-full' : 'h-full w-px',
        disabled ? '' : vertical ? 'cursor-row-resize hover:bg-brand' : 'cursor-col-resize hover:bg-brand',
        dragging ? 'bg-brand' : '',
      ]"
      data-lp-split-divider
      @pointerdown="onPointerdown"
      @dblclick="!pressMoved && toggle()"
      @keydown="onKeydown"
    >
      <!-- A hit area wider than the hairline, and a grip that shows on hover and focus. -->
      <span class="absolute" :class="vertical ? '-inset-y-1.5 inset-x-0' : '-inset-x-1.5 inset-y-0'" aria-hidden="true" />
      <span
        class="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-line bg-surface-raised opacity-0 shadow-sm transition-[opacity,scale] duration-[var(--duration-fast)] group-hover/divider:opacity-100 group-focus-visible/divider:opacity-100 group-focus-visible/divider:border-brand"
        :class="[vertical ? 'h-1.5 w-8' : 'h-8 w-1.5', dragging ? 'scale-110 opacity-100' : '']"
        aria-hidden="true"
      />
    </div>
    </LpContextMenu>
    <div class="min-h-0 min-w-0 flex-1 overflow-auto" data-lp-split-end>
      <slot name="end" />
    </div>
  </div>
</template>
