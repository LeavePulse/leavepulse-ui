<script lang="ts">
/** The tabs' parts, for their `ui` prop, `lpConfig({ ui: { tabs } })` and `[data-part]` CSS. */
/**
 * `list` is the scrolling strip around the tabs, `row` the strip's moving row
 * (its padding), `tablist` the role=tablist element itself (the underline's
 * border-b), then each `trigger`, its `indicator`, and the `panel`.
 */
export type TabsPart = "list" | "row" | "tablist" | "trigger" | "indicator" | "panel"
</script>

<script setup lang="ts">
import { isHTMLElement } from "../composables/useView"
import { useUi, type UiOverrides } from "../composables/useUi"
import { mergeClass } from "../composables/useMergedClass"
import { usePaletteCommands, usePaletteScope } from "../composables/usePaletteCommands"
import { Motion } from "motion-v"
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from "reka-ui"
import { computed, nextTick, onMounted, ref, useId, watch, type FunctionalComponent } from "vue"
import { useResizeObserver } from "../composables/useResizeObserver"
import { usePillTransition } from "../composables/usePillTransition"
import { useJellyPill, usePillMode, type PillMode } from "../composables/useJellyPill"
import { useStepHistory } from "../composables/useOverlayHistory"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { useLabels } from "../composables/useLpConfig"
import { joinMenus, MENU_LABELS, type MenuLabels } from "./menuItems"
import LpSkeleton from "./LpSkeleton.vue"
import LpTabFace from "./LpTabFace.vue"
import LpScrollStrip from "./LpScrollStrip.vue"
import { BOTTOM_BAR, BOTTOM_ITEM, BOTTOM_MARKER, pickTab } from "./tabs"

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
  }>(),
  { variant: "contained", accent: false, block: false, hoverFollow: true, compact: false, history: undefined, pill: undefined, closable: false },
)

const bottom = computed(() => props.variant === "bottom")
const emit = defineEmits<{
  (e: "update:modelValue", value: string): void
  /** A tab was closed from its menu (Close, Close others, Close to the right: once per tab). */
  (e: "close", value: string): void
}>()

const menuWords = useLabels<MenuLabels>("menu", MENU_LABELS)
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
  if (bottom.value) return
  strip.value?.reveal(list.value?.$el?.querySelector('[data-state="active"]'), { smooth })
}
watch(current, () => void nextTick(() => revealActive(true)))
onMounted(() => requestAnimationFrame(() => revealActive(false)))
useResizeObserver(() => strip.value?.scroller, () => revealActive(false))

/*
 * reka selects a tab on mousedown, so a press meant to drag the row would
 * pick whichever tab it started on. Mouse picks wait for the click instead,
 * which a drag swallows; the keyboard still selects as focus moves.
 */
function holdMousePick(event: MouseEvent) {
  if (event.button !== 0 || event.ctrlKey || bottom.value) return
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
const jelly = computed(() => pillMode.value === "jelly")
const jellyKey = computed(() => {
  if (!jelly.value) return null
  const key = !bottom.value && hovered.value ? hovered.value : current.value
  return props.items.some((item) => item.value === key) ? key : null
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

const ui = useUi<TabsPart>(
  "tabs",
  () => ({
    list: props.variant === "contained" && !bottom.value ? "rounded-control border border-line bg-surface-soft" : "",
    trigger: [
      "relative inline-flex items-center justify-center outline-none transition-[color,opacity] duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-ring data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45",
      bottom.value ? BOTTOM_ITEM : "shrink-0 gap-1.5 whitespace-nowrap text-sm",
      props.block && !bottom.value ? "flex-1" : "",
      props.variant === "underline" ? "rounded-t-inner px-3 pt-1.5 pb-2" : "",
      props.variant === "contained" || props.variant === "plain" ? "rounded-inner px-3 py-1.5" : "",
      props.accent ? "data-[state=active]:text-brand" : "data-[state=active]:text-ink",
    ].join(" "),
    indicator:
      props.variant === "underline"
        ? ["absolute inset-x-0 -bottom-px z-0 h-0.5 rounded-full", props.accent ? "bg-brand" : "bg-ink"].join(" ")
        : bottom.value
          ? [BOTTOM_MARKER, props.accent ? "bg-brand" : "bg-ink"].join(" ")
          : ["absolute inset-0 z-0 rounded-inner shadow-sm", props.accent ? "border border-brand/35 bg-brand/12" : "border border-line bg-surface-raised"].join(" "),
    panel: "mt-3 overflow-hidden",
    row: props.variant === "contained" ? "p-1" : "",
    tablist: [
      bottom.value ? BOTTOM_BAR : ["flex w-max min-w-full gap-1", props.variant === "underline" ? "border-b border-line" : ""].join(" "),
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
    :model-value="current"
    @update:model-value="(v) => select(v as string)"
  >
    <component
      :is="bottom ? Passthrough : LpScrollStrip"
      ref="strip"
      v-bind="bottom ? {} : {
        inline: !block,
        class: ui.list || undefined,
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
        v-for="(item, index) in items"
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
          v-if="!jelly && pillUnder(item.value, current)"
          :layout-id="pillId"
          :transition="pillTransition"
          :class="ui.indicator"
          data-part="indicator"
        />
        <!-- #tab draws the tab's face; the trigger (its role, keys and marker) stays the kit's. -->
        <slot name="tab" :item="item" :active="current === item.value">
          <LpTabFace :item="item" :bottom="bottom" :compact="compact" :active="current === item.value" :icon-size="iconSize" />
        </slot>
      </TabsTrigger>
      </LpContextMenu>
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
