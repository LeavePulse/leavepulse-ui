import GestureDemo from "../../GestureDemo.vue"
import type { EntryDef } from "../shared"

export default {
  name: "Gestures",
  description:
    "One gesture engine behind every drag, swipe, pinch and long press in the kit: `useGesture(el, options)` binds it to an element, `createGesture(options)` returns handlers to bind yourself.\n\n- Drag: a press becomes a drag past the slop (8 px for a finger, 4 for a mouse); until then nothing is captured or prevented, so a click on what is under it still lands, and a drag swallows the click it ends with.\n- Axis: `axis: \"x\"` lets a press that starts vertical go, so the page scrolls; `\"lock\"` commits to the first axis taken.\n- Release: `onDragEnd` gets velocity (px/ms over the last 100 ms) and the swipe it made; `cancelled` is set when the browser or a second finger took the pointer, or on Escape.\n- Pinch: two fingers report scale and origin; `longPress` fires after a still hold and swallows the click after it.\n- Helpers: `shouldDismiss` (swipe to dismiss, the card above), `pageAfterSwipe` and `rubberClamp` (swipe between items, the slides), `glide` (momentum), `createDragSession` (the same decision fed from touch events, as the drawer's edge pull does).\n- Used by LpDrawer's edge pull and swipe to close, LpLightbox, LpMapPicker, LpVideoTrim, LpScrollStrip and the touch hold of LpTooltip and LpHoverCard.",
  components: { GestureDemo },
  template: `<GestureDemo />`,
  thumb: `<div class="relative h-32 w-56">
  <div class="absolute left-4 top-6 h-20 w-32 rounded-card border border-line bg-surface-raised shadow-panel" />
  <svg class="absolute inset-0 size-full text-brand" viewBox="0 0 224 128" fill="none" aria-hidden="true"><path d="M60 64 C 100 40, 140 40, 190 60" stroke="currentColor" stroke-width="2" stroke-dasharray="4 5" stroke-linecap="round"/><circle cx="190" cy="60" r="9" fill="currentColor" fill-opacity=".25" stroke="currentColor" stroke-width="2"/></svg>
  <div class="absolute bottom-0 left-0 flex gap-1.5 text-[10px] text-muted"><span class="rounded-pill border border-line px-1.5">drag</span><span class="rounded-pill border border-line px-1.5">swipe</span><span class="rounded-pill border border-line px-1.5">pinch</span><span class="rounded-pill border border-line px-1.5">hold</span></div>
</div>`,
  thumbState: false,
} satisfies EntryDef
