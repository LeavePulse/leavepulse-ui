<script lang="ts">
export default { inheritAttrs: false }

/** The truncated text's parts, for its `ui` prop, `lpConfig({ ui: { truncate } })` and `[data-part]` CSS. */
export type TruncatePart = "root" | "text" | "copy"
</script>

<script setup lang="ts">
/*
 * Text that may not fit: cut with an ellipsis, and the whole of it in a tip —
 * but only when something was actually cut. A tip that repeats the text you
 * can already read in full is noise, and a list of names where every row
 * pops one up teaches people to ignore them.
 *
 *   <LpTruncate :text="server.name" />
 *   <LpTruncate :text="description" :lines="2" />
 *   <LpTruncate :text="commitHash" middle :tail="6" copyable />
 *
 * Whether it was cut is measured, not guessed: a ResizeObserver re-checks when
 * the box resizes (a sidebar collapsing, a column dragged), so the tip appears
 * and disappears with the layout.
 *
 * `middle` cuts out of the middle instead (`/home/u…/report.pdf`), for ids,
 * paths and hashes, whose two ends are what people compare. The browser has
 * no CSS for that, so the longest fitting cut is found by measuring with the
 * element's own font (see `middleTruncate`). Assistive tech always gets the
 * full text: the cut version is only drawn.
 *
 * A truncated value becomes focusable, so the tip is reachable by keyboard too.
 */
import { nodeWindow } from "../composables/useView"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useResizeObserver } from "../composables/useResizeObserver"
import LpCopyButton from "./LpCopyButton.vue"
import LpTooltip from "./LpTooltip.vue"
import { middleTruncate } from "./fieldText"

const props = withDefaults(
  defineProps<{
    text: string
    /** Lines before the cut. Ignored with `middle`, which is one line by nature. */
    lines?: number
    /** Cut from the middle, keeping both ends. */
    middle?: boolean
    /** With `middle`: how many characters the end keeps. Unset splits evenly. */
    tail?: number
    /** A copy button after the text, for values people paste elsewhere. */
    copyable?: boolean
    /** Where the tip opens. */
    side?: "top" | "right" | "bottom" | "left"
    /** Never show the tip, even when cut (the full text is shown elsewhere). */
    noTooltip?: boolean
    /** Classes for the parts: root (the row), text (the box that cuts), copy (the copy button). */
    ui?: UiOverrides<TruncatePart>
    /**
     * Right-click menu: Copy full text, and Show full text (Show less) while
     * something is cut, then `menuItems`. Default on; false leaves the
     * browser's own. In a row with a menu, it leaves the right-click to the row.
     */
    menu?: boolean
    /** The app's actions, below the built-ins. Given, the text is also a Tab stop, so Shift+F10 reaches them. */
    menuItems?: ContextMenuItemDef[]
    /**
     * Whether cut text is a Tab stop of its own, so the keyboard reaches its
     * tip (default). False, for text inside something already focusable (a
     * table row): the tip shows on hover and while that nearest focusable
     * ancestor has keyboard focus, and a table of cut names does not add a
     * stop per cell. Screen readers read the whole text either way.
     */
    tabStop?: boolean
  }>(),
  { lines: 1, side: "top", menu: true, tabStop: true },
)

const box = ref<HTMLElement | null>(null)
const truncated = ref(false)
const drawn = ref(props.text)

let canvas: CanvasRenderingContext2D | null = null
function measurer(el: HTMLElement): (s: string) => number {
  canvas ??= el.ownerDocument.createElement("canvas").getContext("2d")
  const style = nodeWindow(el).getComputedStyle(el)
  // Built from the longhands: Firefox leaves the `font` shorthand empty in
  // computed styles.
  if (canvas) canvas.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  const spacing = Number.parseFloat(style.letterSpacing) || 0
  return (s) => (canvas ? canvas.measureText(s).width + spacing * Array.from(s).length : 0)
}

function measure() {
  const el = box.value
  // Shown whole on request: what was cut is still what "Show less" goes back to.
  if (!el || expanded.value) return
  if (props.middle) {
    const width = el.clientWidth
    if (!width) return
    const widthOf = measurer(el)
    // Half a pixel of slack: canvas and layout round sub-pixels differently.
    const fit = middleTruncate(props.text, (s) => widthOf(s) <= width - 0.5, { tail: props.tail })
    drawn.value = fit
    truncated.value = fit !== props.text
    return
  }
  truncated.value = props.lines > 1 ? el.scrollHeight > el.clientHeight + 1 : el.scrollWidth > el.clientWidth + 0.5
}

useResizeObserver(box, () => measure())
const hostFocused = ref(false)
let unlisten = () => {}
let gone = false
onBeforeUnmount(() => {
  gone = true
  unlisten()
})
onMounted(async () => {
  measure()
  // The row's own attributes are set after its children mount.
  if (!props.tabStop) await nextTick()
  const host = props.tabStop ? null : box.value?.parentElement?.closest<HTMLElement>("[tabindex]")
  if (host && !gone) {
    const onIn = (event: FocusEvent) => (hostFocused.value = event.target === host && host.matches(":focus-visible"))
    const onOut = () => (hostFocused.value = false)
    host.addEventListener("focusin", onIn)
    host.addEventListener("focusout", onOut)
    unlisten = () => {
      host.removeEventListener("focusin", onIn)
      host.removeEventListener("focusout", onOut)
    }
  }
  // Web fonts land after mount and change every width.
  void box.value?.ownerDocument.fonts?.ready.then(() => measure())
})
watch(
  () => [props.text, props.lines, props.middle, props.tail],
  async () => {
    drawn.value = props.text
    await nextTick()
    measure()
  },
)

/* Shown whole, from the menu, until it is shortened again or the text changes. */
const expanded = ref(false)
watch(() => props.text, () => (expanded.value = false))
watch(expanded, async (open) => {
  if (open) return
  await nextTick()
  measure()
})

const { host, tabindex, mark, ring } = useReadingMenu({
  menu: () => props.menu,
  menuItems: () => props.menuItems,
  items: (b) => [
    b.copyItem(props.text, b.labels.value.copyFullText),
    ...(truncated.value || expanded.value
      ? [{
          label: expanded.value ? b.labels.value.showLess : b.labels.value.showFull,
          icon: expanded.value ? "lucide:chevrons-down-up" : "lucide:unfold-vertical",
          onSelect: () => (expanded.value = !expanded.value),
        }]
      : []),
  ],
})

const clampStyle = computed(() =>
  !expanded.value && !props.middle && props.lines > 1
    ? { display: "-webkit-box", WebkitBoxOrient: "vertical" as const, WebkitLineClamp: props.lines, overflow: "hidden" }
    : undefined,
)
const boxClass = computed(() =>
  expanded.value ? "break-words" : props.middle ? "block overflow-hidden whitespace-pre" : props.lines > 1 ? "break-words" : "block truncate",
)

const ui = useUi<TruncatePart>(
  "truncate",
  () => ({
    root: "inline-flex min-w-0 max-w-full items-center gap-1 align-bottom",
    text: "min-w-0 flex-1 rounded-[2px] outline-none focus-visible:ring-2 focus-visible:ring-ring",
    copy: "-my-1 size-6 shrink-0 text-muted",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <span
    data-part="root"
    :class="[rootClass, ring]"
    :tabindex="tabindex"
    :data-lp-menu-host="mark"
    v-bind="rest"
    data-lp-truncate
    @contextmenu="host.onContextMenu"
  >
    <LpTooltip :content="text" :side="side" :disabled="noTooltip || !truncated || expanded" :shown="hostFocused">
      <span
        ref="box"
        :class="[ui.text, boxClass]"
        data-part="text"
        :style="clampStyle"
        :tabindex="truncated && !noTooltip && tabStop ? 0 : undefined"
      >
        <template v-if="middle && !expanded">
          <span aria-hidden="true">{{ drawn }}</span>
          <!-- The full text, invisible and flat, gives the box its natural
               width; without it the box would shrink to the cut text and
               never grow back when room opens up. -->
          <span aria-hidden="true" class="invisible block h-0">{{ text }}</span>
          <span class="sr-only">{{ text }}</span>
        </template>
        <template v-else>{{ text }}</template>
      </span>
    </LpTooltip>
    <LpCopyButton v-if="copyable" :value="text" size="xs" :class="ui.copy" data-part="copy" />
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </span>
</template>
