<script setup lang="ts">
/*
 * The kit's overlay scrollbar over a floating panel that scrolls itself (a
 * menu, a submenu, a picker panel): the same bar as LpScrollArea's, while the
 * panel keeps its native scrolling, so keyboard navigation still brings the
 * highlighted row into view, typeahead and the edge fades keep working, and
 * nothing in the panel's structure changes. Put it first in the panel, beside
 * MenuScrollFade; it reads its parent as the scroller and hides that
 * element's own bar while it draws one. A finger keeps the browser's bar.
 *
 * It sits in a sticky strip of no height pinned to the top of the panel, and
 * the bar hangs from it over the panel's full visible height, against its
 * right wall (the panel's padding is measured and stepped over, and so is the
 * row gap of a flex or grid panel, so the rows below do not move).
 */
import { onBeforeUnmount, onMounted, ref } from "vue"
import { nodeWindow } from "../composables/useView"
import { finePointer, useOverlayBar } from "./overlayBar"
import { BAR_FADE, BAR_Y, BAR_Y_SIZE, THUMB_Y, THUMB_Y_ROUND } from "./scrollbar"

const hostEl = ref<HTMLElement | null>(null)
const barEl = ref<HTMLElement | null>(null)
const active = ref(false)
const box = ref({ top: 0, right: 0, height: 0, gap: 0 })

let scrollerEl: HTMLElement | null = null
let sizes: ResizeObserver | undefined
let children: MutationObserver | undefined

const bar = useOverlayBar(barEl, { scroller: () => scrollerEl })
const { thumb, scrollable, state } = bar

function fit() {
  const view = scrollerEl
  if (!view) return
  const style = nodeWindow(view).getComputedStyle(view)
  box.value = {
    top: parseFloat(style.paddingTop) || 0,
    right: parseFloat(style.paddingRight) || 0,
    height: view.clientHeight,
    gap: style.display.includes("flex") || style.display.includes("grid") ? parseFloat(style.rowGap) || 0 : 0,
  }
}

function laidOut() {
  fit()
  bar.measureLaidOut()
}

function watchChildren(view: HTMLElement) {
  sizes?.disconnect()
  sizes = new (nodeWindow(view).ResizeObserver)(laidOut)
  sizes.observe(view)
  for (const child of Array.from(view.children)) sizes.observe(child)
}

onMounted(() => {
  scrollerEl = hostEl.value?.parentElement ?? null
  const view = scrollerEl
  if (!view || !finePointer(view)) return
  active.value = true
  view.classList.add("lp-scrollbar-none")
  view.addEventListener("scroll", bar.onScroll, { passive: true })
  watchChildren(view)
  children = new (nodeWindow(view).MutationObserver)(() => watchChildren(view))
  children.observe(view, { childList: true })
  fit()
  bar.measure()
})

onBeforeUnmount(() => {
  bar.stop()
  sizes?.disconnect()
  children?.disconnect()
  if (!scrollerEl || !active.value) return
  scrollerEl.removeEventListener("scroll", bar.onScroll)
  scrollerEl.classList.remove("lp-scrollbar-none")
})
// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// A strip of no height, pinned to the top of the scrolling panel; its own margins cancel out.
</script>

<template>
  <div
    ref="hostEl"
    aria-hidden="true"
    data-part="scrollbar"
    data-lp-panel-scrollbar
    class="pointer-events-none sticky top-0 z-20 h-0"
    :style="{ marginTop: `-${box.top}px`, marginBottom: `${box.top - box.gap}px` }"
  >
    <div
      ref="barEl"
      :class="[BAR_Y, BAR_Y_SIZE.floating, BAR_FADE, 'pointer-events-auto absolute top-0']"
      :data-state="active && scrollable ? state : undefined"
      :style="{ right: `-${box.right}px`, height: `${box.height}px`, visibility: active && scrollable ? undefined : 'hidden' }"
      @pointerenter="bar.onEnter"
      @pointerleave="bar.onLeave"
      @pointerdown="bar.onTrackPointerDown"
    >
      <div
        data-lp-thumb
        :class="[THUMB_Y, THUMB_Y_ROUND.floating]"
        :style="{ top: `${thumb.top}px`, height: `${thumb.height}px`, position: 'absolute', right: '0.25rem' }"
        @pointerdown.stop="bar.onThumbPointerDown"
      />
    </div>
  </div>
</template>
