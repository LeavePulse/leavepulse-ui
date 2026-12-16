<script lang="ts">
/** The page scrollbar's parts, for its `ui` prop, `lpConfig({ ui: { pageScrollbar } })` and `[data-part]` CSS. */
export type PageScrollbarPart = "root" | "thumb"
</script>

<script setup lang="ts">
/*
 * The kit's overlay scrollbar for the document itself, for a page that scrolls
 * the window (LpAppShell's default): the same bar as LpScrollArea's, drawn by
 * the kit over the content instead of the browser's beside it.
 *
 *   <LpPageScrollbar top="4rem" />
 *
 * The browser's own bar is hidden while this is mounted, so the page no longer
 * loses its width to a gutter, nor changes width when it starts to scroll. The
 * scrolling stays the browser's: wheel, keyboard, touch, find-in-page, anchors,
 * scroll restoration, sticky, a full-page screenshot and printing are untouched
 * (the bar is not printed, and at rest it is not drawn). What the kit adds is
 * the drawing, a thumb that drags, and a press beside it that pages.
 *
 * With a mouse or touchpad it draws the bar, also where the browser's bars
 * float over the content (macOS, GTK on Linux, Windows 11's overlay setting).
 * With a finger as the main pointer (phones, tablets) it draws nothing and
 * leaves the browser's.
 *
 * `top` and `bottom` keep the bar clear of what covers the window's edges: a
 * sticky header, a bottom bar. Any CSS length, a variable included, and a
 * change eases.
 */
import { onBeforeUnmount, onMounted, ref } from "vue"
import { useUi, type UiOverrides } from "../composables/useUi"
import { nodeWindow } from "../composables/useView"
import { finePointer, useOverlayBar } from "./overlayBar"
import { BAR_FADE, BAR_Y, BAR_Y_SIZE, hideNativeBar, THUMB_Y, THUMB_Y_ROUND } from "./scrollbar"

const props = withDefaults(
  defineProps<{
    top?: string
    bottom?: string
    /** Classes for the bar's parts: root (the track along the window's edge), thumb. */
    ui?: UiOverrides<PageScrollbarPart>
  }>(),
  { top: "0px", bottom: "0px" },
)

const barEl = ref<HTMLElement | null>(null)
const active = ref(false)

let releaseNative: (() => void) | undefined
let doc: Document | undefined
let sizes: ResizeObserver | undefined

/* A dialog that locks the page locks the bar with it. */
function locked(): boolean {
  return !!doc && nodeWindow(doc).getComputedStyle(doc.body).overflow === "hidden"
}

const bar = useOverlayBar(barEl, { scroller: () => (doc?.scrollingElement as HTMLElement | null) ?? null, locked })
const { thumb, scrollable, state } = bar

/*
 * A change of the page's size is measured where the observer reports it, which
 * is after the browser has laid the page out: the sizes are read for free there.
 * Put off to the next frame instead, the read landed after whatever that frame
 * had changed first (a list's rows starting their entrance) and laid the page
 * out again for it, the cost of a whole table inside the frame that showed it.
 */
onMounted(() => {
  const host = barEl.value ?? undefined
  doc = host?.ownerDocument
  if (!doc || !finePointer(doc)) return
  active.value = true
  releaseNative = hideNativeBar(doc)
  const win = nodeWindow(doc)
  win.addEventListener("scroll", bar.onScroll, { passive: true })
  win.addEventListener("resize", bar.measureSoon)
  sizes = new win.ResizeObserver(bar.measureLaidOut)
  sizes.observe(doc.body)
  if (host) sizes.observe(host)
  bar.measure()
})

onBeforeUnmount(() => {
  bar.stop()
  sizes?.disconnect()
  if (!doc || !active.value) return
  const win = nodeWindow(doc)
  win.removeEventListener("scroll", bar.onScroll)
  win.removeEventListener("resize", bar.measureSoon)
  releaseNative?.()
})

const ui = useUi<PageScrollbarPart>(
  "pageScrollbar",
  () => ({
    root: `${BAR_Y} ${BAR_Y_SIZE.wall} ${BAR_FADE} fixed right-0 z-(--z-sticky) transition-[top,bottom] duration-[var(--duration-medium)] ease-[var(--ease-settle)] print:hidden`,
    thumb: `absolute right-px ${THUMB_Y} ${THUMB_Y_ROUND.wall}`,
  }),
  () => props.ui,
)
// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// Always in the DOM, so it can be measured; drawn only where the kit owns the bar.
</script>

<template>
  <div
    ref="barEl"
    aria-hidden="true"
    data-lp-page-scrollbar
    :class="ui.root"
    data-part="root"
    :data-state="active && scrollable ? state : undefined"
    :style="{ top: props.top, bottom: props.bottom, visibility: active && scrollable ? undefined : 'hidden' }"
    @pointerenter="bar.onEnter"
    @pointerleave="bar.onLeave"
    @pointerdown="bar.onTrackPointerDown"
  >
    <div
      data-lp-thumb
      :class="ui.thumb"
      data-part="thumb"
      :style="{ top: `${thumb.top}px`, height: `${thumb.height}px` }"
      @pointerdown.stop="bar.onThumbPointerDown"
    />
  </div>
</template>
