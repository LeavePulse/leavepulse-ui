<script lang="ts">
// Classes merge with the bar's own (it was a fragment of fixed constants).
export default { inheritAttrs: false }

/** The bar's parts, for its `ui` prop, `lpConfig({ ui: { bottomNav } })` and `[data-part]` CSS. */
export type BottomNavPart = "bar" | "item" | "marker"
</script>

<script setup lang="ts">
/*
 * A phone app's bottom navigation: the main pages along the bottom edge, each
 * a real link (or a button that emits `select`), the current one marked by a
 * bar that slides between them, and "More" last for everything else.
 *
 * It looks exactly like LpTabs' bottom variant, sharing its bar and its tab
 * face, but it is navigation between pages, not tabs within one: links that a
 * screen reader announces as links, that open in a new tab when asked to, and
 * that need no router call from the app. LpAppShell shows one on phones with
 * `bottomNav`; an app with a shell of its own uses it directly.
 *
 * `pill="jelly"` (the default under the soft look) is the expanding bar: the
 * pages show as icons, the current one opens to show its label beside its
 * icon, and a light tile under it moves on two springs (useJellyPill),
 * stretching over the old and new page before it lands with a small wobble.
 * The tile follows the opening label as it goes, so the two move together.
 *
 * `orientation="vertical"` stands the same pages up as a rail on the screen's
 * `edge`, for a phone held sideways, where a bar along the bottom eats a large
 * share of a 360px height: each page its icon over a short label, the current
 * one marked by a tile behind its icon that slides between them, "More" last.
 * The rail keeps clear of the notch and the system's Back strip. LpAppShell
 * switches its bar to it by itself.
 */
import { Motion } from "motion-v"
import { computed, ref, useId } from "vue"
import { nodeWindow } from "../composables/realm"
import { useFoot } from "../composables/foot"
import { useBarLabels } from "../composables/useBarLabels"
import { useJellyPill, usePillMode, type PillMode } from "../composables/useJellyPill"
import { usePillTransition } from "../composables/usePillTransition"
import { useLabels, useLinkComponent } from "../composables/useLpConfig"
import { resolveLink, type ResolvedLink } from "./link"
import LpTabFace from "./LpTabFace.vue"
import type { SidebarItem } from "./sidebar"
import { BOTTOM_BAR, BOTTOM_ITEM, BOTTOM_MARKER, RAIL_BAR, RAIL_ITEM, RAIL_MARKER } from "./tabs"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import { extrasFor, joinMenus, type MenuExtras } from "./menuItems"

/** Wording of the bottom navigation. */
export type BottomNavLabels = {
  nav: string
  more: string
}

const props = withDefaults(
  defineProps<{
    items: SidebarItem[]
    /** Active page id. Ignored when `isActive` is given. */
    modelValue?: string
    isActive?: (item: SidebarItem) => boolean
    /** A last "More" entry that emits `more` (the shell opens its drawer). */
    more?: boolean
    /** Marks "More" current: the page shown is one of those behind it. */
    moreActive?: boolean
    /** Whether what "More" opens is open now, told to assistive tech. */
    moreExpanded?: boolean
    /** The id of what "More" opens, while it is in the page. */
    moreControls?: string
    label?: string
    labels?: Partial<BottomNavLabels>
    /**
     * How the current page is marked: "slide" is a bar along the top edge that
     * flies between pages; "jelly" opens the current page's label beside its
     * icon over a tile that stretches across and lands with a wobble. Unset
     * follows the look (`Look.pill`; jelly under the soft look), else "slide".
     */
    pill?: PillMode
    /** Classes for the parts: bar, item, marker (the sliding bar over the current page). */
    ui?: UiOverrides<BottomNavPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key on an entry), headed
     * by the entry: Open, Open in new tab and Copy link for a page that is a
     * link, Open for one that is a button. False leaves the browser's own menu.
     */
    menu?: boolean
    /** The app's own items, below the entry's: a list, or a function of the entry (null for "More"). */
    menuItems?: MenuExtras<SidebarItem | null>
    /** `"vertical"`: a rail on the screen's side edge in place of the bar along the bottom. */
    orientation?: "horizontal" | "vertical"
    /** The edge a vertical rail stands on, whose safe area it keeps clear of. */
    edge?: "left" | "right"
  }>(),
  { more: false, moreActive: false, moreExpanded: false, pill: undefined, menu: true, orientation: "horizontal", edge: "left" },
)

/* Loaded on the first right-click; the entry is the one carrying the click. */
const entryMenu = useMenuHost(
  (event) => (event.target as Element).closest?.<HTMLElement>("[data-pill-key]"),
  (items, el) => {
    const key = el.dataset.pillKey
    const item = props.items.find((entry) => entry.id === key) ?? null
    return {
      title: item?.label ?? text.value.more,
      icon: item ? item.icon : "lucide:menu",
      items: joinMenus(items.entryItems(el), extrasFor(props.menuItems, item)),
    }
  },
  { enabled: () => props.menu },
)

const emit = defineEmits<{
  (e: "select", item: SidebarItem): void
  (e: "more"): void
}>()

const text = useLabels<BottomNavLabels>("bottomNav", { nav: "Main", more: "More" }, () => props.labels)
const linkComponent = useLinkComponent()
const pillTransition = usePillTransition()
const markerId = `lp-bottom-nav-${useId()}`

function active(item: SidebarItem): boolean {
  return props.isActive ? props.isActive(item) : item.id === props.modelValue
}

function rowOf(item: SidebarItem): ResolvedLink {
  const link = item.disabled ? null : resolveLink(linkComponent.value, { to: item.to, href: item.href })
  return link ?? { is: "button", props: { type: "button", disabled: item.disabled || undefined } }
}

const ROW = "relative flex items-center justify-center outline-none transition-[color,opacity] duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-ring"

const pillMode = usePillMode(() => props.pill)
const vertical = computed(() => props.orientation === "vertical")
/* The rail marks its page with a tile behind the icon whatever the pill: the jelly opens a label sideways, which a column has no room for. */
const jelly = computed(() => pillMode.value === "jelly" && !vertical.value)

// The expanding bar: a row sized by what each tab shows (the current one is
// wider by its label), the tile a soft fill inset from the tab's edges.
const ui = useUi<BottomNavPart>(
  "bottomNav",
  () =>
    vertical.value
      ? { bar: mergeClass(RAIL_BAR[props.edge], "relative"), item: `${ROW} ${RAIL_ITEM}`, marker: RAIL_MARKER }
      : jelly.value
      ? {
          bar: mergeClass(BOTTOM_BAR, "relative flex"),
          item: mergeClass(`${ROW} ${BOTTOM_ITEM}`, "flex-[1_1_auto] flex-row gap-0 px-2 text-xs"),
          marker: "absolute inset-x-1 inset-y-2 z-0 rounded-pill bg-brand/12",
        }
      : { bar: BOTTOM_BAR, item: `${ROW} ${BOTTOM_ITEM}`, marker: `${BOTTOM_MARKER} bg-brand` },
  () => props.ui,
)
const { class: barClass, attrs: rest } = useMergedAttrs(() => ui.value.bar)

const MORE = "lp:more"
const navRef = ref<HTMLElement | null>(null)
/* Toasts stand above the bar, where it lies along the window's own foot. */
useFoot(
  () => navRef.value,
  (el) => !vertical.value && el.getBoundingClientRect().bottom >= nodeWindow(el).innerHeight - 1,
)
const barLabels = useBarLabels(() => navRef.value, {
  content: () => [props.items.map((item) => item.label).join("\n"), props.more, text.value.more, jelly.value],
  expand: () => jelly.value,
})
const jellyKey = computed(() => {
  if (!jelly.value) return null
  if (props.more && props.moreActive) return MORE
  return props.items.find((item) => active(item))?.id ?? null
})
const jellyPill = useJellyPill({ container: () => navRef.value, key: () => jellyKey.value, enabled: () => jelly.value })
</script>

<template>
  <nav
    ref="navRef"
    v-bind="rest"
    :aria-label="label ?? text.nav"
    :class="barClass"
    data-lp-bottom-nav
    :data-orientation="orientation"
    data-part="bar"
    @contextmenu="entryMenu.onContextMenu"
  >
    <span
      v-if="jelly && jellyPill.shown.value"
      class="pointer-events-none absolute z-0"
      :style="jellyPill.style.value"
      aria-hidden="true"
      data-lp-jelly-pill
    >
      <span :class="ui.marker" data-part="marker" />
    </span>
    <component
      :is="rowOf(item).is"
      v-for="item in items"
      :key="item.id"
      v-bind="rowOf(item).props"
      :aria-current="active(item) ? 'page' : undefined"
      :data-pill-key="item.id"
      :class="[ui.item, item.disabled ? 'cursor-not-allowed opacity-45' : active(item) ? 'text-brand' : 'text-muted']"
      data-part="item"
      @click="emit('select', item)"
    >
      <Motion v-if="!jelly && active(item)" :layout-id="`${markerId}-${orientation}`" :transition="pillTransition" :class="ui.marker" data-part="marker" />
      <!-- #item draws the tab's face; the link around it stays the bar's. -->
      <slot name="item" :item="item" :active="active(item)">
        <LpTabFace :item="item" bottom :expand="jelly" :labels="barLabels" :active="active(item)" />
      </slot>
    </component>
    <button
      v-if="more"
      type="button"
      aria-haspopup="dialog"
      :aria-expanded="moreExpanded"
      :aria-controls="moreControls"
      :aria-current="moreActive ? 'true' : undefined"
      :data-pill-key="MORE"
      :class="[ui.item, moreActive ? 'text-brand' : 'text-muted']"
      data-part="item"
      @click="emit('more')"
    >
      <Motion v-if="!jelly && moreActive" :layout-id="`${markerId}-${orientation}`" :transition="pillTransition" :class="ui.marker" data-part="marker" />
      <LpTabFace :item="{ label: text.more, icon: 'lucide:menu' }" bottom :expand="jelly" :labels="barLabels" :active="moreActive" />
    </button>
    <LazyMenu v-if="entryMenu.wanted.value" v-bind="entryMenu.props" />
  </nav>
</template>
