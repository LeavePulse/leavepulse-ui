<script lang="ts">
/** The tabs' parts, for their `ui` prop, `lpConfig({ ui: { tabs } })` and `[data-part]` CSS. */
/**
 * `list` is the scrolling strip around the tabs, `row` the strip's moving row
 * (its padding), `tablist` the role=tablist element itself (the underline's
 * border-b), then each `trigger`, its `indicator`, and the `panel`. With a
 * `#trailing` slot, `bar` is the row holding the strip and `trailing` (and
 * carries the underline's baseline across both).
 */
export type TabsPart = "list" | "row" | "tablist" | "trigger" | "indicator" | "panel" | "bar" | "trailing"

/** Wording of the tabs' own controls. */
export interface TabsLabels extends Record<string, string> {
  /** The button that holds the tabs without room, with `overflow="more"`. */
  more: string
}

export const TABS_LABELS: TabsLabels = { more: "More" }
</script>

<script setup lang="ts">
import { isHTMLElement, nodeWindow } from "../composables/useView"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useFillSelection } from "../looks/look"
import { mergeClass } from "../composables/useMergedClass"
import { usePaletteCommands, usePaletteScope } from "../composables/usePaletteCommands"
import { Motion } from "motion-v"
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from "reka-ui"
import { computed, nextTick, onMounted, ref, useId, useSlots, watch, type FunctionalComponent } from "vue"
import { useBarLabels } from "../composables/useBarLabels"
import { useResizeObserver } from "../composables/useResizeObserver"
import { prefersReducedMotion } from "../composables/easing"
import { useMediaQuery } from "../composables/useMediaQuery"
import { usePillTransition } from "../composables/usePillTransition"
import { useJellyPill, usePillMode, type PillMode } from "../composables/useJellyPill"
import { useStepHistory } from "../composables/useOverlayHistory"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpDropdownMenu from "./LpDropdownMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpRollingText from "./LpRollingText.vue"
import { useLabels } from "../composables/useLpConfig"
import { joinMenus, MENU_LABELS, type MenuLabels } from "./menuItems"
import LpSkeleton from "./LpSkeleton.vue"
import LpTabFace from "./LpTabFace.vue"
import LpScrollStrip from "./LpScrollStrip.vue"
import { BOTTOM_BAR, BOTTOM_CROWD, BOTTOM_ITEM, BOTTOM_MARKER, BOTTOM_SCROLL, pickTab, visibleTabCount } from "./tabs"

export interface TabItem {
  value: string
  label: string
  /** Optional iconify name (e.g. "lucide:palette"), shown left of the label. */
  icon?: string
  /** A small dot on the tab: something behind it wants a look (unread, a problem). */
  dot?: boolean
  /**
   * A count chip after the label (number or short string), as on sidebar
   * items: how much is behind the tab, not merely that something is.
   */
  badge?: number | string
  /** Shown but not selectable; skipped by the arrow keys and by hover. */
  disabled?: boolean
  /** Right-click menu for this tab, headed by its label. */
  menu?: ContextMenuItemDef[]
  /** This tab can be closed from its menu (over the tabs' own `closable`). */
  closable?: boolean
}

const props = withDefaults(
  defineProps<{
    modelValue?: string
    /** Initially active tab when `v-model` is not bound (default: the first). */
    defaultValue?: string
    items: TabItem[]
    /**
     * "contained" (default) wraps the triggers in a bordered, filled bar.
     * "plain" drops the container chrome — a flat row of tabs with only the
     * sliding pill marking the active one (for nav bars over a custom surface).
     * "underline" is a flat row over a hairline baseline, marking the active
     * tab with a sliding bottom bar instead of a pill (page-section nav style).
     * "bottom" is a phone's bottom navigation: full width, equal-share tabs
     * with the icon over the label, a sliding bar along the top edge marking
     * the active one, and padding for the gesture strip and side insets of an
     * edge-to-edge screen. Place it as the last row of the layout.
     */
    variant?: "contained" | "plain" | "underline" | "bottom"
    /** The tabs' icon size in px (14, or 22 in the bottom bar). */
    iconSize?: number
    /** Tint the active pill + label with the brand colour (nav-bar style). */
    accent?: boolean
    /** Stretch the bar to full width with equal-share triggers. */
    block?: boolean
    /** Accessible name of the tab list, e.g. "Main" for an app's navigation. */
    label?: string
    /**
     * The marker glides under the hovered tab and springs back on leave (the
     * default). False pins it to the selected tab: calmer for a dense header
     * where the pointer crosses the bar on its way elsewhere.
     */
    hoverFollow?: boolean
    /**
     * How the marker moves between tabs: "slide" flies it there, "jelly"
     * stretches it over the old and new tab, front edge first, and lands with
     * a small wobble. Unset follows the look (`Look.pill`; jelly under the
     * soft look), else "slide".
     */
    pill?: PillMode
    /**
     * Icons only, the label kept for screen readers and shown on hover. For a
     * header that cannot fit every label: a tab cut off at the edge, or hidden
     * under the actions beside it, cannot be reached at all. Tabs without an
     * icon keep their label.
     */
    compact?: boolean
    /**
     * Record each switch as a browser history entry, so Back returns to the
     * previous tab. Unset follows the overlay the tabs sit in (a modal or a
     * drawer with history on, see `provideOverlayHistory`) and is off
     * elsewhere: a page's own tabs belong in its URL. `false` opts out inside
     * an overlay, `true` opts in on a page that keeps no URL of its own.
     */
    history?: boolean
    /** Classes for the parts: list (the strip's frame), trigger, indicator (the sliding marker), panel. */
    ui?: UiOverrides<TabsPart>
    /**
     * Every tab can be closed (or set `closable` on a tab): its right-click
     * menu (also Shift+F10 / the menu key) gains Close, Close others and
     * Close to the right, beside the tab's own `menu`, and each emits `close`
     * once per tab, which the app removes. Words: scope "menu".
     */
    closable?: boolean
    /**
     * What happens when the tabs do not fit. `scroll` (the default): the row
     * scrolls sideways. `more`: the tabs that do not fit move, in order, into a
     * "More" button at the end of the row, with their labels; when the open
     * tab is one of them the button wears its name and the marker. Reach for
     * this before `compact`: a row of bare icons makes people guess. The tabs
     * take the width they are given (in a flex row, give them `flex-1 min-w-0`).
     */
    overflow?: "scroll" | "more"
    /**
     * `vertical` stacks the tabs in a column with the panel beside it: the
     * list of sections of a master-detail page. Up and Down move between them
     * (Home and End jump), the marker slides along the column (a bar at its
     * start edge under "underline"), and the `#tab` slot draws each row, so a
     * row can carry its own count or dot. A count sits at the row's end.
     * "bottom" stays a horizontal bar, and the jelly marker slides here.
     */
    orientation?: "horizontal" | "vertical"
    /**
     * With `orientation="vertical"`: narrower than this (px, or a breakpoint:
     * sm 640, md 768, lg 1024) the column turns back into the horizontal strip
     * above the panel, as a phone has no room for a column beside it.
     */
    horizontalBelow?: number | "sm" | "md" | "lg"
    labels?: Partial<TabsLabels>
  }>(),
  { orientation: "horizontal", variant: "contained", accent: false, block: false, hoverFollow: true, compact: false, history: undefined, pill: undefined, closable: false, overflow: "scroll" },
)

const bottom = computed(() => props.variant === "bottom")

const BREAKPOINTS = { sm: 640, md: 768, lg: 1024 } as const
const narrow = useMediaQuery(
  props.horizontalBelow === undefined
    ? "not all"
    : `(max-width: ${(typeof props.horizontalBelow === "number" ? props.horizontalBelow : BREAKPOINTS[props.horizontalBelow]) - 0.02}px)`,
)
const vertical = computed(() => props.orientation === "vertical" && !bottom.value && !narrow.value)
/* In a column a tab's count sits at the row's end, the counts lined up under each other. */
const VERTICAL_FACE = { badge: "ms-auto" }

/*
 * Content at the end of the row (a filter, an action, a status): the tabs and
 * it share one bar, and under "underline" the baseline runs the bar's whole
 * width, under the trailing content too, instead of stopping where the tabs
 * end. The tabs take what the trailing content leaves.
 */
const slots = useSlots()
const trailing = computed(() => !!slots.trailing && !bottom.value)
const trailingEl = ref<HTMLElement | null>(null)
const emit = defineEmits<{
  (e: "update:modelValue", value: string): void
  /** A tab was closed from its menu (Close, Close others, Close to the right: once per tab). */
  (e: "close", value: string): void
}>()

const menuWords = useLabels<MenuLabels>("menu", MENU_LABELS)
const tabWords = useLabels<TabsLabels>("tabs", TABS_LABELS, () => props.labels)
const canClose = (item: TabItem) => item.closable ?? props.closable

/** A tab's right-click menu: its own `menu`, then closing it, the others, or those after it. */
function tabMenu(item: TabItem, index: number): ContextMenuItemDef[] {
  if (!canClose(item)) return item.menu ?? []
  const l = menuWords.value
  const others = props.items.filter((tab, i) => i !== index && canClose(tab))
  const right = props.items.slice(index + 1).filter(canClose)
  const close = (tabs: TabItem[]) => tabs.forEach((tab) => emit("close", tab.value))
  return joinMenus(item.menu, [
    { label: l.close, icon: "lucide:x", onSelect: () => close([item]) },
    { label: l.closeOthers, icon: "lucide:circle-x", disabled: !others.length, onSelect: () => close(others) },
    { label: l.closeRight, icon: "lucide:arrow-right-to-line", disabled: !right.length, onSelect: () => close(right) },
  ])
}

// Held here rather than left to reka, so the active marker follows the active
// tab in uncontrolled use too: reading the prop alone left it unmarked.
const current = ref(props.modelValue ?? pickTab(props.items, props.defaultValue))
watch(
  () => props.modelValue,
  (value) => {
    if (value !== undefined) current.value = value
  },
)

// Uncontrolled, the tabs re-pick when the list changes under them: items that
// arrive after the first render, or a removed or disabled current tab, would
// otherwise leave no tab active. Bound with v-model the choice is the app's.
watch(
  () => props.items.map((item) => [item.value, item.disabled]),
  () => {
    if (props.modelValue === undefined) current.value = pickTab(props.items, current.value)
  },
  { deep: true },
)

/*
 * Overflow into "More": every tab is measured once in a hidden row (its real
 * face, so a count or an icon is counted), and the bar shows as many as fit
 * the width the tabs are given, the rest listed under More. Measured again
 * when the bar or the faces change size (a font arriving, a count growing).
 */
const MORE = "__lp-more"
const MORE_GAP = 4
const TRAILING_GAP = 12
const more = computed(() => props.overflow === "more" && !bottom.value && !vertical.value)
const rootRef = ref<{ $el: HTMLElement } | null>(null)
const measure = ref<HTMLElement | null>(null)
const shown = ref(Number.POSITIVE_INFINITY)
function remeasure() {
  if (!more.value) return
  const root = rootRef.value?.$el
  const box = measure.value
  const frame = (strip.value as unknown as { $el?: HTMLElement } | null)?.$el ?? null
  const tablist = list.value?.$el
  if (!root || !box) return
  const faces = [...box.children] as HTMLElement[]
  const widths = faces.slice(0, props.items.length).map((el) => el.getBoundingClientRect().width)
  const moreFace = faces[props.items.length]
  const moreWidth = moreFace ? moreFace.getBoundingClientRect().width : 72
  const moreLabel = moreFace?.querySelector<HTMLElement>("[data-more-label]")?.getBoundingClientRect().width ?? 32
  const chrome = frame && tablist ? Math.max(0, frame.getBoundingClientRect().width - tablist.getBoundingClientRect().width) : 0
  const beside = trailing.value && trailingEl.value ? trailingEl.value.getBoundingClientRect().width + TRAILING_GAP : 0
  const available = root.getBoundingClientRect().width - chrome - beside
  const activeIndex = props.items.findIndex((item) => item.value === current.value)
  shown.value = visibleTabCount(widths, available, moreWidth, MORE_GAP, activeIndex, moreWidth - moreLabel)
}
useResizeObserver(() => (more.value ? rootRef.value?.$el : null), () => remeasure())
useResizeObserver(() => measure.value, () => remeasure())
useResizeObserver(() => (more.value && trailing.value ? trailingEl.value : null), () => remeasure())
watch(() => [props.items.map((item) => `${item.value}|${item.label}|${item.badge ?? ""}|${item.icon ?? ""}`).join(","), current.value, props.overflow], () => void nextTick(remeasure))
const visibleItems = computed(() => (more.value ? props.items.slice(0, shown.value) : props.items))
const hiddenItems = computed(() => (more.value ? props.items.slice(shown.value) : []))
const activeHidden = computed(() => hiddenItems.value.find((item) => item.value === current.value) ?? null)
/* Where the marker sits: the active tab, or More when the active tab is in it. */
const markerKey = computed(() => (activeHidden.value ? MORE : current.value))
const moreMenu = computed<ContextMenuItemDef[]>(() =>
  hiddenItems.value.map((item) => ({
    label: item.badge != null ? `${item.label} (${item.badge})` : item.label,
    icon: item.icon,
    disabled: item.disabled,
    selected: item.value === current.value,
    onSelect: () => select(item.value),
  })),
)

// A row wider than its container scrolls sideways (a phone, a narrow card)
// instead of wrapping each label onto two lines. LpScrollStrip lets a mouse
// reach the tabs off to the side (wheel, drag, edge buttons), and the active
// tab is brought into view whenever it changes, including from outside, and
// also on mount and when the row resizes: a tab picked by the address before
// the first paint, or left beyond the edge by a narrower window, would
// otherwise sit off-screen with nothing saying which section is open. Those
// two jump; only a change the person can follow eases.
const strip = ref<InstanceType<typeof LpScrollStrip> | null>(null)
const Passthrough: FunctionalComponent = (_, { slots }) => slots.default?.()
const list = ref<{ $el: HTMLElement } | null>(null)
function revealActive(smooth: boolean) {
  if (vertical.value) return
  const row = list.value?.$el
  if (bottom.value) {
    const active = row?.querySelector<HTMLElement>('[data-state="active"]')
    if (!row || !active || row.scrollWidth <= row.clientWidth) return
    const from = row.getBoundingClientRect()
    const at = active.getBoundingClientRect()
    row.scrollBy({ left: at.left + at.width / 2 - (from.left + from.width / 2), behavior: smooth && !prefersReducedMotion(nodeWindow(row)) ? "smooth" : "instant" })
    return
  }
  strip.value?.reveal(list.value?.$el?.querySelector('[data-state="active"]'), { smooth })
}
watch(current, () => void nextTick(() => revealActive(true)))
onMounted(() => requestAnimationFrame(() => revealActive(false)))
const barLabels = useBarLabels(() => list.value?.$el as HTMLElement | undefined, {
  content: () => props.items.map((item) => item.label).join("\n"),
  enabled: () => bottom.value,
})
useResizeObserver(() => (bottom.value ? list.value?.$el : strip.value?.scroller), () => revealActive(false))

/*
 * reka selects a tab on mousedown, so a press meant to drag the row would
 * pick whichever tab it started on. Mouse picks wait for the click instead,
 * which a drag swallows; the keyboard still selects as focus moves.
 */
function holdMousePick(event: MouseEvent) {
  if (event.button !== 0 || event.ctrlKey || bottom.value || vertical.value) return
  if (!isHTMLElement(event.target) || !event.target.closest('[role="tab"]')) return
  event.stopPropagation()
  event.preventDefault()
}
function clickPick(item: TabItem) {
  if (!item.disabled && !bottom.value) select(item.value)
}

function show(value: string) {
  if (props.modelValue === undefined) current.value = value
  emit("update:modelValue", value)
}

const { record } = useStepHistory({
  mode: () => props.history,
  set: show,
  has: (value) => props.items.some((item) => item.value === value && !item.disabled),
})

function select(value: string) {
  const from = current.value
  show(value)
  // Recorded once the switch took: a bound value the app refused is not a step.
  void nextTick(() => {
    if (from !== undefined && current.value === value) record(from, value)
  })
}

// The pill sits under the hovered tab, falling back to the active one
// (UAProject header behaviour). motion-v shared layoutId animates the move.
// The id must be unique per instance — a shared constant makes the pill fly
// between separate LpTabs on the same page.
const pillId = `lp-tab-indicator-${useId()}`
const hovered = ref<string | null>(null)

// Pill move spring (snaps to instant under reduced motion); shared with the
// other pill-indicator components.
const pillTransition = usePillTransition()

// Panel height spring: when the active #panel differs in height, the wrapper
// grows/shrinks smoothly instead of snapping. The kit's layout feel, as the
// drag layout in LayoutNode; collapses to instant under reduced motion.
const panelLayoutTransition = usePillTransition("layout")

// A bottom bar marks only the active tab: on a phone a tap is the hover, and
// a bar that chased the mouse across a desktop window would point at a tab
// nobody chose.
function pillUnder(value: string, active?: string): boolean {
  if (bottom.value) return active === value
  return hovered.value ? hovered.value === value : active === value
}

// The jelly marker: one element for the row, under the same tab, its two
// edges on springs (useJellyPill). It lives in the tablist, so it scrolls
// with the tabs.
const pillMode = usePillMode(() => props.pill)
const jelly = computed(() => pillMode.value === "jelly" && !vertical.value)
const jellyKey = computed(() => {
  if (!jelly.value) return null
  const key = !bottom.value && hovered.value ? hovered.value : markerKey.value
  return key === MORE || props.items.some((item) => item.value === key) ? key : null
})
const jellyPill = useJellyPill({ container: () => list.value?.$el, key: () => jellyKey.value, enabled: () => jelly.value })

/*
 * Drop focus after a mouse pick.
 *
 * Tabs implement the ARIA roving-focus pattern: while a trigger holds focus,
 * ←/→ move between tabs. That is correct for keyboard users, but a *click*
 * also leaves focus on the trigger — so afterwards the arrow keys silently
 * belong to the tab strip, and any arrow-key handling the surrounding app has
 * (walking a grid, moving a selection) appears to be broken until the user
 * clicks somewhere else.
 *
 * Blurring on pointerup restores the arrows to the page without touching the
 * keyboard path: Tab/←/→ navigation still focuses triggers and still works,
 * because those never fire a pointer event.
 */
function releaseFocusAfterPointer(event: PointerEvent) {
  const target = event.currentTarget
  if (isHTMLElement(target)) target.blur()
}

const fill = useFillSelection()
const ui = useUi<TabsPart>(
  "tabs",
  () => ({
    list: props.variant === "contained" && !bottom.value ? (fill.value ? "rounded-control border border-line-strong bg-surface-inset" : "rounded-control border border-line bg-surface-soft") : "",
    trigger: [
      "relative inline-flex items-center outline-none transition-[color,opacity] duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-ring data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45",
      vertical.value ? "w-full justify-start gap-2 text-start text-sm" : "justify-center",
      bottom.value ? BOTTOM_ITEM : vertical.value ? "" : "shrink-0 gap-1.5 whitespace-nowrap text-sm",
      props.block && !bottom.value && !vertical.value ? "flex-1" : "",
      props.variant === "underline" ? (vertical.value ? "rounded-e-inner px-3 py-1.5" : "rounded-t-inner px-3 pt-1.5 pb-2") : "",
      props.variant === "contained" || props.variant === "plain" ? "rounded-inner px-3 py-1.5" : "",
      props.accent ? "data-[state=active]:text-brand" : "data-[state=active]:text-ink",
    ].join(" "),
    indicator:
      props.variant === "underline"
        ? [vertical.value ? "absolute inset-y-0 -start-px z-0 w-0.5 rounded-full" : "absolute inset-x-0 -bottom-px z-0 h-0.5 rounded-full", props.accent ? "bg-brand" : "bg-ink"].join(" ")
        : bottom.value
          ? [BOTTOM_MARKER, props.accent ? "bg-brand" : "bg-ink"].join(" ")
          : props.accent
            ? "absolute inset-0 z-0 rounded-inner border border-brand/35 bg-brand/12 shadow-sm"
            : fill.value
              ? "absolute inset-0 z-0 rounded-inner bg-selected"
              : "absolute inset-0 z-0 rounded-inner border border-line bg-surface-raised shadow-sm",
    panel: vertical.value ? "min-w-0 flex-1 overflow-hidden" : "mt-3 overflow-hidden",
    row: props.variant === "contained" ? "p-1" : "",
    bar: [
      vertical.value ? "flex shrink-0 flex-col gap-3" : "relative flex min-w-0 items-end gap-3",
      props.variant === "underline" && !vertical.value ? "before:pointer-events-none before:absolute before:inset-x-0 before:bottom-0 before:h-px before:bg-line" : "",
    ].join(" "),
    trailing: vertical.value ? "flex items-center gap-2" : "ml-auto flex shrink-0 items-center gap-2 self-center",
    tablist: [
      bottom.value
        ? mergeClass(BOTTOM_BAR, props.items.length > BOTTOM_CROWD && BOTTOM_SCROLL)
        : vertical.value
          ? ["flex flex-col gap-0.5", props.variant === "underline" ? "border-s border-line" : ""].join(" ")
          : ["flex w-max min-w-full gap-1", props.variant === "underline" ? (trailing.value ? "border-b border-transparent" : "border-b border-line") : ""].join(" "),
      jelly.value ? "relative" : "",
    ].join(" "),
  }),
  () => props.ui,
)

const paletteScope = usePaletteScope()
usePaletteCommands(() => props.items.map(item => ({
  id: `${paletteScope?.id}/tabs/${pillId}/${item.value}`, label: props.label ? `${props.label}: ${item.label}` : item.label,
  icon: item.icon, disabled: item.disabled, onSelect: () => select(item.value),
})), { automatic: true })
</script>

<template>
  <TabsRoot
    ref="rootRef"
    :class="more ? 'relative min-w-0' : vertical ? 'flex min-w-0 items-start gap-4' : undefined"
    :orientation="vertical ? 'vertical' : 'horizontal'"
    :data-orientation="vertical ? 'vertical' : 'horizontal'"
    :model-value="current"
    @update:model-value="(v) => select(v as string)"
  >
    <component :is="trailing ? 'div' : Passthrough" v-bind="trailing ? { class: ui.bar, 'data-part': 'bar' } : {}">
    <component
      :is="bottom ? Passthrough : vertical ? 'div' : LpScrollStrip"
      ref="strip"
      v-bind="bottom ? {} : vertical ? { class: mergeClass(ui.list, ui.row, !trailing && 'shrink-0'), 'data-part': 'list' } : {
        inline: !block,
        class: mergeClass(ui.list, trailing && 'min-w-0', trailing && (block || more) && 'flex-1') || undefined,
        'data-part': 'list',
        contentClass: ui.row || undefined,
      }"
    >
    <TabsList
      ref="list"
      :aria-label="label"
      :class="ui.tablist"
      data-part="tablist"
      @pointerleave="hovered = null"
      @mousedown.capture="holdMousePick"
    >
      <span
        v-if="jelly && jellyPill.shown.value"
        class="pointer-events-none absolute z-0"
        :style="jellyPill.style.value"
        aria-hidden="true"
        data-lp-jelly-pill
      >
        <span :class="ui.indicator" data-part="indicator" />
      </span>
      <!-- Passthrough when the tab has no menu, so it keeps the native one. -->
      <LpContextMenu
        v-for="(item, index) in visibleItems"
        :key="item.value"
        :items="tabMenu(item, index)"
        :title="item.label"
        :title-icon="item.icon"
      >
      <TabsTrigger
        :value="item.value"
        :disabled="item.disabled"
        :data-pill-key="item.value"
        :title="compact && item.icon && !bottom ? item.label : undefined"
        :class="mergeClass(hovered === item.value && !bottom ? 'text-ink' : !hoverFollow && !bottom ? 'text-muted hover:text-ink' : 'text-muted', ui.trigger)"
        data-part="trigger"
        @pointerenter="hoverFollow && !item.disabled && (hovered = item.value)"
        @pointerup="releaseFocusAfterPointer"
        @click="clickPick(item)"
      >
        <!-- Active marker: a bar under the tab in "underline", over it in
             "bottom", a filled pill otherwise. All slide between tabs via the
             shared motion layoutId. -->
        <Motion
          v-if="!jelly && pillUnder(item.value, markerKey)"
          :layout-id="pillId"
          :transition="pillTransition"
          :class="ui.indicator"
          data-part="indicator"
        />
        <!-- #tab draws the tab's face; the trigger (its role, keys and marker) stays the kit's. -->
        <slot name="tab" :item="item" :active="current === item.value">
          <LpTabFace :item="item" :bottom="bottom" :labels="bottom ? barLabels : undefined" :compact="compact" :active="current === item.value" :icon-size="iconSize" :ui="vertical ? VERTICAL_FACE : undefined" />
        </slot>
      </TabsTrigger>
      </LpContextMenu>
      <!-- The tabs without room, by name: More wears the open one's label and its marker. -->
      <LpDropdownMenu v-if="hiddenItems.length" :items="moreMenu" align="start" :title="label">
        <template #trigger>
          <button
            type="button"
            :class="mergeClass(hovered === MORE ? 'text-ink' : 'text-muted', ui.trigger)"
            :data-state="activeHidden ? 'active' : 'inactive'"
            :data-pill-key="MORE"
            :aria-label="activeHidden ? `${tabWords.more}: ${activeHidden.label}` : tabWords.more"
            data-lp-tabs-more
            data-part="trigger"
            @pointerenter="hoverFollow && (hovered = MORE)"
            @pointerup="releaseFocusAfterPointer"
          >
            <Motion
              v-if="!jelly && pillUnder(MORE, markerKey)"
              :layout-id="pillId"
              :transition="pillTransition"
              :class="ui.indicator"
              data-part="indicator"
            />
            <LpIcon v-if="activeHidden?.icon" :name="activeHidden.icon" :size="iconSize ?? 14" class="relative z-10" />
            <span class="relative z-10"><LpRollingText :value="activeHidden?.label ?? tabWords.more" /></span>
            <LpIcon name="lucide:chevron-down" :size="14" class="relative z-10 opacity-70" />
          </button>
        </template>
      </LpDropdownMenu>
      <!-- Items that arrive later (counts from a server, tabs from a route)
           would otherwise leave an empty frame that pops to full width. A
           few tab-shaped blocks of the same height hold the place instead. -->
      <template v-if="!items.length">
        <span v-for="n in (bottom ? 4 : 3)" :key="`skeleton-${n}`" class="flex items-center justify-center" :class="bottom ? 'min-h-14 flex-col gap-1.5 py-1.5' : 'px-1 py-1.5'">
          <LpSkeleton v-if="bottom" rounded="pill" class="size-5" />
          <LpSkeleton :class="bottom ? 'h-2.5 w-10' : 'h-5 w-16'" />
        </span>
      </template>
    </TabsList>
    </component>
    <div v-if="trailing" ref="trailingEl" :class="ui.trailing" data-part="trailing">
      <slot name="trailing" />
    </div>
    </component>

    <!-- Animated panels: only rendered if a per-item #panel slot is provided.
         The Motion wrapper layout-animates its height so switching to a taller
         or shorter panel grows/shrinks smoothly instead of snapping. -->
    <Motion
      v-if="$slots.panel"
      :layout="true"
      :transition="panelLayoutTransition"
      :class="ui.panel"
      data-part="panel"
    >
      <TabsContent
        v-for="item in items"
        :key="item.value"
        :value="item.value"
        class="outline-none [--rise:6px] data-[state=active]:animate-[rise-in_200ms_var(--ease-emphasized)]"
      >
        <slot name="panel" :value="item.value" />
      </TabsContent>
    </Motion>

    <!-- Every tab's face, laid out unseen, so the bar knows what fits. -->
    <div
      v-if="more"
      ref="measure"
      aria-hidden="true"
      inert
      class="pointer-events-none invisible absolute left-0 top-0 flex h-0 gap-1 overflow-hidden whitespace-nowrap"
    >
      <span v-for="item in items" :key="item.value" :class="mergeClass(ui.trigger, 'shrink-0')">
        <LpTabFace :item="item" :active="false" :icon-size="iconSize" />
      </span>
      <span :class="mergeClass(ui.trigger, 'shrink-0')">
        <span data-more-label>{{ tabWords.more }}</span>
        <LpIcon name="lucide:chevron-down" :size="14" />
      </span>
    </div>

    <slot />
  </TabsRoot>
</template>

<style scoped>
.lp-tab-badge-enter-active,
.lp-tab-badge-leave-active {
  transition:
    opacity var(--duration-fast) var(--ease-emphasized),
    transform var(--duration-fast) var(--ease-emphasized);
}
.lp-tab-badge-enter-from,
.lp-tab-badge-leave-to {
  opacity: 0;
  transform: scale(0.6);
}
@media (prefers-reduced-motion: reduce) {
  .lp-tab-badge-enter-active,
  .lp-tab-badge-leave-active {
    transition: none;
  }
}
</style>
