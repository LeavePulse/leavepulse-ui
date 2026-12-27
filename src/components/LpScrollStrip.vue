<script lang="ts">
/** The strip's parts, for its `ui` prop, `lpConfig({ ui: { scrollStrip } })` and `[data-part]` CSS. */
export type ScrollStripPart = "root" | "row" | "button"
</script>

<script setup lang="ts">
/*
 * A row that scrolls sideways and can be reached with any input: tabs, chips,
 * branch pills, a filmstrip. The scrollbar is hidden, so useScrollStrip gives
 * the mouse its way in (the wheel and drag-to-scroll), the edges with items
 * beyond them fade, and on a device with a fine pointer a hover shows a
 * previous and a next button on whichever side still has something to show.
 * Touch keeps its native scrolling and any scroll snap the row sets.
 *
 * The default slot is the row's content; `contentClass` styles the scrolling
 * row itself (gap, padding, snap), the class on the component its frame. The
 * buttons are a pointer's shortcut and stay out of the tab order: the
 * keyboard reaches the items, and the focused one is scrolled into view.
 * Class and style go on the frame; any other attribute (an aria-label, a
 * role, listeners) lands on the row, which is the element the items sit in.
 */
import { computed, ref, useAttrs } from "vue"
import { useScrollStrip } from "../composables/useScrollStrip"
import { useGivenClass } from "../composables/classMarks"
import { useUi, type UiOverrides } from "../composables/useUi"
import ScrollStripButtons from "./ScrollStripButtons.vue"
import { STRIP_BUTTON } from "./scrollStrip"

defineOptions({ inheritAttrs: false })
const attrs = useAttrs()
const givenClass = useGivenClass()
const rowAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs
  return rest
})

const props = withDefaults(
  defineProps<{
    /** Classes for the scrolling row (layout, gap, padding, snap). */
    contentClass?: unknown
    /** Fade the edges that have items beyond them. */
    fade?: boolean
    /** Previous/next buttons: `auto` shows them on hover where the pointer is fine (a mouse), true on any device, false never. */
    buttons?: boolean | "auto"
    /** Map a vertical wheel to sideways scrolling while the row can move. */
    wheel?: boolean
    /** Drag to scroll with a mouse or pen. */
    drag?: boolean
    /** The row element's tag. */
    as?: string
    /** Size to the content up to the parent's width (inline-flex), rather than fill the line. */
    inline?: boolean
    /** Classes for the parts: root (the frame), row (the scrolling row), button (the previous/next buttons). */
    ui?: UiOverrides<ScrollStripPart>
  }>(),
  { fade: true, buttons: "auto", wheel: true, drag: true, as: "div", inline: false },
)

const scroller = ref<HTMLElement | null>(null)
const strip = useScrollStrip(scroller, { wheel: () => props.wheel, drag: () => props.drag })

defineExpose({ scroller, page: strip.page, scrollBy: strip.scrollBy, reveal: strip.reveal, measure: strip.measure, overflowing: strip.overflowing, atStart: strip.atStart, atEnd: strip.atEnd })

const ui = useUi<ScrollStripPart>(
  "scrollStrip",
  () => ({
    root: "group/strip relative min-w-0",
    row: "lp-scrollbar-none flex min-w-0 flex-1 overflow-x-auto overflow-y-hidden",
    button: STRIP_BUTTON,
  }),
  () => props.ui,
)

// Template:
// The row scrolls sideways only: overflow-x auto makes overflow-y auto too, and a pixel of overhang (an underline marker) let the wheel nudge the row up and down.
// (Here, not as an HTML comment at the template's root: in dev that makes the root a fragment, so $el,
// a parent's v-hint and attribute fallthrough miss the element.)
</script>

<template>
  <div :class="[ui.root, inline ? 'inline-flex max-w-full' : 'flex', givenClass()]" :style="attrs.style as never" data-lp-strip data-part="root">
    <component
      :is="as"
      v-bind="rowAttrs"
      ref="scroller"
      :class="[ui.row, contentClass, fade ? 'lp-strip-fade' : '', strip.dragging.value ? 'cursor-grabbing select-none' : '']"
      :data-lp-more-start="strip.overflowing.value && !strip.atStart.value ? '' : undefined"
      :data-lp-more-end="strip.overflowing.value && !strip.atEnd.value ? '' : undefined"
      data-lp-strip-row
      data-part="row"
    >
      <slot />
    </component>
    <ScrollStripButtons :strip="strip" :buttons="buttons" :button-class="ui.button" />
  </div>
</template>
