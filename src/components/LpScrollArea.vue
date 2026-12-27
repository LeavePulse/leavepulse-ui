<script lang="ts">
/** The scroll area's parts, for its `ui` prop, `lpConfig({ ui: { scrollArea } })` and `[data-part]` CSS. */
export type ScrollAreaPart = "root" | "scrollbar" | "thumb" | "viewport" | "content"
</script>

<script setup lang="ts">
/*
 * Drawn overlay scrollbar (reka ScrollArea). Floats over content — never
 * reserves layout width, so the viewport doesn't jump. Thin at rest, a touch
 * thicker on hover; fades in/out (reka Presence keeps it mounted through the
 * exit animation). Rounded only on the OUTER edge — the side flush to the wall
 * stays square. Themed via tokens; native scroll/keyboard/touch preserved.
 *
 * Every scrolling surface of the kit shows this same bar. Popovers and hover
 * cards scroll inside an LpScrollArea; menus, submenus, select and
 * autocomplete lists, suggestion lists, the chat thread and the shell's aside
 * keep their own native scrolling (keyboard, typeahead, scroll-into-view) and
 * draw the identical bar over it (PanelScrollbar), hiding the browser's under
 * a mouse or touchpad and keeping it under a finger.
 */
import { computed, onBeforeUnmount, ref, watch } from "vue"
import {
  ScrollAreaRoot,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "reka-ui"
import { nodeWindow } from "../composables/useView"
import { usePageDirection } from "../composables/usePageDirection"
import { mergeClass } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import {
  BAR_FADE,
  BAR_X,
  BAR_X_SIZE,
  BAR_Y,
  BAR_Y_SIZE,
  pageToward,
  SCROLL_HIDE_DELAY_MS,
  THUMB_X,
  THUMB_X_ROUND,
  THUMB_Y,
  THUMB_Y_ROUND,
} from "./scrollbar"

// `fade` softens whichever of the top/bottom edges currently has content beyond
// it, so a clipped list reads as continuing rather than as cut off. On by
// default: a hard crop through a row looks like damage wherever it happens, and
// every consumer wanted it. Pass `:fade="false"` where the edge must stay
// crisp — content that has to be read to its last pixel.
// `contentClass` styles the scrollable CONTENT container (the viewport's inner
// wrapper) — put list layout here (display:grid / gap / padding), not on the
// component root, since items live inside reka's viewport.
// `floating` is for a region that sits inside a card or a panel rather than
// against a wall: the bar keeps a gap from the edge and its thumb is rounded at
// both ends. Flush to a wall, a half-rounded thumb reads as part of the frame;
// in the middle of a card the same thumb looks sliced off.
// `barInsetTop` (any CSS length) pulls the vertical scrollbar down by that much,
// so it doesn't run under a sticky header pinned at the top of the viewport. It
// is the viewport's scroll-padding too: a row brought into view by focus stops
// below that header rather than under it.
// Wheel and keyboard scrolling ease by default. `instant` opts back out, and
// any consumer that DRIVES the scroll itself needs it: CSS scroll-behaviour
// also governs programmatic scrolling, overriding `scrollTo({behavior:"auto"})`
// and animating even a plain `scrollTop = n`. A log tail pinning itself to the
// newest line, or restoring a position after prepending rows, has to land
// instantly — see LpLogViewer.
const props = withDefaults(
  defineProps<{
    fade?: boolean
    instant?: boolean
    floating?: boolean
    contentClass?: string
    barInsetTop?: string
    /**
     * Classes for the parts: root, scrollbar (each bar's hit strip, over its
     * axis' own classes; `data-orientation` tells them apart), thumb (the
     * visible rail), viewport (the scrolling element), content (the wrapper
     * inside it, before `contentClass`).
     */
    ui?: UiOverrides<ScrollAreaPart>
  }>(),
  { fade: true, instant: false, floating: false },
)

// Re-emit the native scroll event of the underlying viewport so consumers that
// drive scroll-following (e.g. log tails) can track position. The listener is
// bound on ScrollAreaViewport, whose `$attrs` reka forwards onto the scrollable
// element itself.
const emit = defineEmits<{ scroll: [event: Event] }>()

// The bars' and thumbs' classes depend on the axis, so the table holds only
// what they share and the template merges each axis' own under it.
const ui = useUi<ScrollAreaPart>(
  "scrollArea",
  () => ({
    root: "relative flex flex-col overflow-hidden",
    scrollbar: "z-1",
    thumb: "relative",
    viewport: "w-full min-h-0 min-w-0 flex-1 !overflow-y-auto outline-none [&>div]:!block [&>div]:!min-w-0",
    content: "",
  }),
  () => props.ui,
)

// Expose the scrollable viewport element so callers can read/write scrollTop
// (auto-scroll to bottom, "is at bottom" checks). reka's ScrollAreaViewport
// exposes it as `viewportElement`.
const viewportRef = ref<{ viewportElement?: HTMLElement } | null>(null)
const viewportEl = computed<HTMLElement | null>(
  () => viewportRef.value?.viewportElement ?? null,
)
defineExpose({ viewportEl })
const direction = usePageDirection(() => viewportEl.value?.closest<HTMLElement>("[data-lp-scroll-area]"))

/*
 * The viewport is focusable so the keyboard can scroll it, and Chrome marks it
 * :focus-visible as soon as any key is pressed after a click inside, so the
 * browser's white outline framed the whole page on the first shortcut. The
 * ring is kept for focus that arrived by Tab and dropped for focus a pointer
 * put there.
 */
const pointerFocus = ref(false)
function onViewportPointerDown() {
  pointerFocus.value = true
}
function onViewportBlur() {
  pointerFocus.value = false
}

// `opacity-0` + the hidden-state fade is what keeps the bar invisible at rest:
// with force-mount the element stays in the DOM, so a one-shot fade-out alone
// would snap back to visible once the animation finished.
const edge = computed(() => (props.floating ? "floating" : "wall"))

// Dragging the thumb pulls the pointer off the bar and across the content, and
// the browser reads that as a text selection — the rows highlight blue while
// the user is only trying to scroll. Suppressed for the duration of the drag
// rather than with a blanket `select-none`, which would cost the content its
// selectability for good.
const dragging = ref(false)

/** How far the fade reaches in from an edge that has content beyond it. */
const FADE_PX = 14

const atTop = ref(true)
const atBottom = ref(true)

/// Only the edges that actually hide something are softened. A fixed mask dims
/// the last line of a list that has already been scrolled to the end, which
/// reads as content missing rather than as content continuing.
const fadeMask = computed(() => {
  const top = atTop.value ? "black 0" : `transparent 0, black ${FADE_PX}px`
  const bottom = atBottom.value
    ? "black 100%"
    : `black calc(100% - ${FADE_PX}px), transparent 100%`
  return `linear-gradient(to bottom, ${top}, ${bottom})`
})

function measureEdges(el: HTMLElement) {
  atTop.value = el.scrollTop <= 1
  // A rounded-up scrollHeight can sit a pixel above the sum, so the comparison
  // is given the same slack as the top rather than demanding an exact landing.
  atBottom.value = el.scrollTop + el.clientHeight >= el.scrollHeight - 1
}

/**
 * reka hard-codes `tabindex="0"` on the viewport so a scrollable region can be
 * reached and scrolled by keyboard. That is right when there IS something to
 * scroll and wrong when there isn't: in a dialog whose body fits, the first Tab
 * landed on the box itself, nothing moved on screen, and the shortcut read as
 * broken. The attribute is set after `$attrs`, so a prop cannot override it —
 * it has to come off the element.
 *
 * Kept in sync with content size rather than set once: a list that fills in
 * later becomes scrollable without anything else changing. The viewport's
 * tabindex is therefore this component's alone; `tabindex` on LpScrollArea
 * lands on its root and does not reach it.
 */
function syncViewportFocusable(el: HTMLElement) {
  const scrollable = el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth
  if (scrollable) el.setAttribute("tabindex", "0")
  else el.removeAttribute("tabindex")
}

function onViewportScroll(event: Event) {
  if (props.fade) measureEdges(event.target as HTMLElement)
  emit("scroll", event)
}

// Scrolling is not the only thing that changes what we measure: a list that
// fills in, a panel that resizes, or content short enough to need no fade at
// all never fire a scroll event. Runs regardless of `fade` — the focusable
// state has to track content size even where the fade is off.
let edgeResize: ResizeObserver | undefined
let edgeMutation: MutationObserver | undefined
let edgeFrame = 0
let edgeWindow: Window | undefined

function stopEdgeWatch() {
  if (edgeFrame) edgeWindow?.cancelAnimationFrame(edgeFrame)
  edgeFrame = 0
  edgeResize?.disconnect()
  edgeMutation?.disconnect()
  edgeResize = undefined
  edgeMutation = undefined
}

watch(
  [viewportEl, () => props.fade],
  ([el, enabled]) => {
    stopEdgeWatch()
    if (!el) return

    const remeasure = () => {
      if (enabled) measureEdges(el)
      syncViewportFocusable(el)
    }
    remeasure()

    // The element's own window: the observers belong to the realm they watch.
    const win = nodeWindow(el)
    if (win.ResizeObserver) {
      edgeResize = new win.ResizeObserver(remeasure)
      edgeResize.observe(el)
      // Watching the children too, since a grid that reflows into more rows
      // grows the content box without the viewport's own size moving.
      for (const child of Array.from(el.children)) edgeResize.observe(child)
    }
    // Rows arriving after the first paint are the common case — a list waiting
    // on a query renders empty, and observing only the boxes that existed then
    // left the fade off until something else happened to trigger a measure.
    //
    // Measured in the next frame, not here: a mutation is reported straight
    // after the render that made it, before the browser has laid anything out,
    // so reading the sizes here laid out fifty fresh table rows inside the
    // click that brought them. The resize observer, which reports after layout,
    // usually measures first anyway; the frame covers a change that resized
    // nothing it watches.
    edgeWindow = win
    if (win.MutationObserver) {
      edgeMutation = new win.MutationObserver(() => {
        if (edgeResize) {
          edgeResize.disconnect()
          edgeResize.observe(el)
          for (const child of Array.from(el.children)) edgeResize.observe(child)
        }
        if (!edgeFrame) {
          edgeFrame = win.requestAnimationFrame(() => {
            edgeFrame = 0
            remeasure()
          })
        }
      })
      edgeMutation.observe(el, { childList: true, subtree: true })
    }
  },
  { immediate: true, flush: "post" },
)

onBeforeUnmount(() => {
  stopEdgeWatch()
  stopThumbDrag?.()
})

/*
 * A press on the bar beside the thumb pages towards the pointer (pageToward)
 * instead of reka's jump; the thumb's hit area is as wide as the bar (its
 * `before:`), so a press that meant to grab it does.
 */
function onTrackPointerDown(event: PointerEvent, axis: "x" | "y") {
  const el = viewportEl.value
  const bar = event.currentTarget as HTMLElement
  const thumb = bar.querySelector<HTMLElement>("[data-lp-thumb]")
  if (!el || !thumb || event.button !== 0 || thumb.contains(event.target as Node)) return
  event.preventDefault()
  event.stopImmediatePropagation()
  const rect = thumb.getBoundingClientRect()
  pageToward(el, axis, axis === "y" ? event.clientY < rect.top : event.clientX < rect.left)
}

let stopThumbDrag: (() => void) | null = null

function onThumbPointerDown(event: PointerEvent) {
  dragging.value = true
  stopThumbDrag?.()
  // The thumb's own window: inside an LpFrame the page's never hears the release.
  const win = nodeWindow(event.currentTarget as Node)
  const stop = () => {
    dragging.value = false
    win.removeEventListener("pointerup", stop)
    win.removeEventListener("pointercancel", stop)
    win.removeEventListener("lostpointercapture", stop)
    stopThumbDrag = null
  }
  stopThumbDrag = stop
  // Bound on the window: the pointer is captured by the thumb, and the release
  // routinely happens far outside the scroll area.
  win.addEventListener("pointerup", stop)
  win.addEventListener("pointercancel", stop)
  win.addEventListener("lostpointercapture", stop)
}
// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// A flex column, not a plain block: the viewport below sizes itself with
// `flex-1 min-h-0` rather than `height:100%`. A percentage height resolves
// against the root's own height, which in the common case — a root stretched
// by `flex-1` inside a capped panel — is itself content-derived, so the
// viewport grew to the full content height and scrolled nothing while the
// root clipped the overflow.
</script>

<template>
  <ScrollAreaRoot
    :dir="direction"
    :class="[ui.root, dragging ? 'select-none' : undefined]"
    data-lp-scroll-area
    data-part="root"
    type="hover"
    :scroll-hide-delay="SCROLL_HIDE_DELAY_MS"
  >
    <!-- The bar itself is a pointer target far wider than it looks: the visible
         rail is the thumb, sized below, while the track pads it out to a
         grabbable strip. A 4px-wide hit area is near-impossible to catch with a
         mouse. Padding (not width) carries the extra room so the thumb stays
         flush against the wall. -->
    <!-- force-mount: reka only sets the viewport's `overflow-y: scroll` while a
         vertical scrollbar is MOUNTED, and with type="hover" that happens on
         first hover — so before the pointer ever entered, the region silently
         refused to scroll (wheel included). Mounting it up front fixes that;
         the bar still only becomes visible on hover, via `barFade` below. -->
    <!-- z-1: reka positions the bar absolutely but leaves it on `z-index: auto`,
         and it sits BEFORE the viewport in the DOM — so any positioned row in
         the content painted over it, and a row with an opaque hover background
         swallowed the thumb wherever the pointer went. The bar only has to
         clear its own content, not the page, so a local step is enough. -->
    <ScrollAreaScrollbar
      orientation="vertical"
      force-mount
      :class="mergeClass(BAR_Y, BAR_FADE, BAR_Y_SIZE[edge], ui.scrollbar)"
      data-part="scrollbar"
      :style="barInsetTop ? { marginTop: barInsetTop } : undefined"
      @pointerdown.capture="onTrackPointerDown($event, 'y')"
    >
      <!-- Sized with min-width, not width: reka sets an inline
           `width: var(--reka-scroll-area-thumb-width)` on the thumb, and for a
           VERTICAL bar it only ever defines the height variable — the width one
           stays empty, so the inline rule resolves to 0 and beat a plain `w-1`,
           leaving an invisible thumb. A minimum wins over that without fighting
           the positioning reka owns. -->
      <ScrollAreaThumb
        data-lp-thumb
        :class="mergeClass(THUMB_Y, THUMB_Y_ROUND[edge], ui.thumb)"
        data-part="thumb"
        @pointerdown="onThumbPointerDown"
      />
    </ScrollAreaScrollbar>

    <ScrollAreaScrollbar
      orientation="horizontal"
      :class="mergeClass(BAR_X, BAR_FADE, BAR_X_SIZE[edge], ui.scrollbar)"
      data-part="scrollbar"
      @pointerdown.capture="onTrackPointerDown($event, 'x')"
    >
      <ScrollAreaThumb
        data-lp-thumb
        :class="mergeClass(THUMB_X, THUMB_X_ROUND[edge], ui.thumb)"
        data-part="thumb"
        @pointerdown="onThumbPointerDown"
      />
    </ScrollAreaScrollbar>

    <ScrollAreaViewport
      ref="viewportRef"
      data-part="viewport"
      :class="[
        ui.viewport,
        // Rounded only while it shows the inset focus ring. Otherwise the
        // root clips it: overflow-hidden on a bordered root cuts at the
        // border's inner curve (the radius less the border), where the root's
        // own radius, inherited, left a sliver of fill in each corner between
        // the border and the content.
        pointerFocus ? '' : 'focus-visible:rounded-[inherit]',
        instant ? '' : 'scroll-smooth motion-reduce:scroll-auto',
        pointerFocus ? '' : 'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
      ]"
      :style="{
        ...(fade ? { maskImage: fadeMask, WebkitMaskImage: fadeMask } : undefined),
        ...(barInsetTop ? { scrollPaddingTop: barInsetTop } : undefined),
      }"
      @scroll.passive="onViewportScroll"
      @pointerdown="onViewportPointerDown"
      @focusout="(e: FocusEvent) => e.target === e.currentTarget && onViewportBlur()"
    >
      <div :class="mergeClass(ui.content, contentClass) || undefined" data-part="content">
        <slot />
      </div>
    </ScrollAreaViewport>
  </ScrollAreaRoot>
</template>
