<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The shell's parts, for its `ui` prop, `lpConfig({ ui: { appShell } })` and `[data-part]` CSS. */
export type AppShellPart = "root" | "rail" | "header" | "title" | "actions" | "nav" | "page" | "aside" | "banner"

/** Wording of the shell's own controls and landmarks. */
export type AppShellLabels = {
  openMenu: string
  skipToContent: string
  backToTop: string
  aside: string
  contextNav: string
  /** The header's own navigation, in the `topbar` layout. */
  topNav: string
}
</script>

<script setup lang="ts">
/*
 * Full application shell: the side navigation rail, a top header bar and the
 * page, which is what scrolls.
 *
 * By default the page is the document: it scrolls the window, and the rail,
 * the header and the bottom bar are sticky beside and above it. So everything
 * a browser does with a long page keeps working — a full-page screenshot,
 * printing, the phone's address bar folding away, pull to refresh, a tap on
 * the status bar. `scroll="region"` keeps the older frame instead: the shell
 * is exactly the viewport and the page scrolls inside main (LpScrollArea),
 * which suits a shell embedded in a page of its own. A `fullBleed` page is
 * held to the viewport in either.
 *
 * It owns the things every product's cabinet/console layout was re-implementing
 * by hand — and getting subtly wrong:
 *  - the rail is full viewport height and never scrolls with the page, so the
 *    sidebar footer stays pinned;
 *  - a responsive burger that drives LpSidebar's mobile drawer;
 *  - a default `isActive` (path prefix-match) and a default page title derived
 *    from the nav items, so the header title and the active pill never drift.
 *
 * The header bar's two content-driven regions — the title block and the actions
 * cluster — ease between sizes rather than snapping (LpShift). Those regions
 * change constantly in normal use: actions teleport in per route or per section
 * tab, and every label is translated, so their measurements move under the
 * user. Without the easing each change re-lays the bar in a single frame.
 *
 * Everything product-specific goes through slots: #logo (brand in the rail
 * header), #sidebar-top / #sidebar-actions / #sidebar-footer (pass-through to LpSidebar),
 * #header-actions (right side of the top bar — bell, search, theme switch),
 * #header-title (override the computed title), and the default slot (page body).
 * Overlays that aren't part of the frame (command palette, toaster) live in the
 * host next to <LpAppShell>.
 *
 * Every option below is off until asked for, and the shell's markup without
 * them is what it always was: `headerCollapse`, `backToTop`, `density`,
 * `pageTransition`, `safeArea`, the #aside region and `adaptiveNav`.
 *
 * A phone held sideways (PHONE_LANDSCAPE_QUERY) has about 360px of height, and
 * a bottom bar takes a large share of it. There `bottomNav` stands its pages up
 * as a rail on the rail's side, as native apps do: icons over short labels,
 * the current page marked, "More" last, clear of the notch and the system's
 * Back strip. The page gets the bar's height back and gives the rail its
 * width; turned back upright, the bar returns. Either way the arrival slides in
 * from its edge while the page eases into the room. `bottomNavLandscape="bar"`
 * keeps the bar.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useSlots, watch } from "vue"
import { easingToken, durationToken, prefersReducedMotion } from "../composables/easing"
import { useLabels, useLinkComponent } from "../composables/useLpConfig"
import { resolveLink } from "./link"
import { useResizeObserver } from "../composables/useResizeObserver"
import { useMediaQuery, usePhoneLandscape } from "../composables/useMediaQuery"
import { useScrollMemory } from "../composables/scrollMemory"
import { useScrollStrip } from "../composables/useScrollStrip"
import { isHTMLElement, nodeWindow, useView, viewWindow } from "../composables/useView"
import AppShellContextNav from "./AppShellContextNav.vue"
import {
  bottomMoreShown,
  contextNavItems,
  DENSITY_CLASS,
  headerCollapsedAfter,
  NAV_BREAKPOINT_PX,
  resolveNavMode,
  type AdaptiveNav,
  type NavBreakpoint,
  type NavMode,
  type ShellDensity,
} from "./appShell"
import LpBottomNav from "./LpBottomNav.vue"
import LpContextSwitcher from "./LpContextSwitcher.vue"
import LpButton from "./LpButton.vue"
import LpIcon from "./LpIcon.vue"
import LpPopover from "./LpPopover.vue"
import LpPageMenu from "./LpPageMenu.vue"
import LpPageScrollbar from "./LpPageScrollbar.vue"
import type { NativeMenuPolicy } from "../composables/menuRoot"
import type { PullFrom } from "./drawerPull"
import type { PageMenuItems } from "../composables/pageMenu"
import LpScrollArea from "./LpScrollArea.vue"
import LpShift from "./LpShift.vue"
import ScrollStripButtons from "./ScrollStripButtons.vue"
import { STRIP_BUTTON_BESIDE } from "./scrollStrip"
import LpBreadcrumbs, { type Crumb } from "./LpBreadcrumbs.vue"
import LpSidebar from "./LpSidebar.vue"
import type { AppContext, SidebarItem, SidebarSection, SidebarSize } from "./sidebar"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { insetClasses, railSticky, SHELL_ROWS, shellGrid, type ShellLayout, type ShellSide } from "./shellLayout"

export type { SidebarItem, SidebarSection } from "./sidebar"

/* Past this much scrolled the way back up is worth a button. */
const BACK_TO_TOP_AFTER_PX = 600

// The header actions scroll sideways on a narrow bar; a mouse reaches the ones
// past the edge with the wheel, a drag or the edge buttons a hover shows, and
// the clipped edge fades. They are an LpShift, which eases its own width, so
// they take the strip's composable and its buttons rather than its frame. The
// buttons sit in the flow beside the strip, overlapping it, since the header's
// boxes stay out of positioning (content centres on the whole bar).
const headerActions = ref<{ $el: HTMLElement } | null>(null)
/* From md the actions overflow visibly (a badge hangs over the bar's edge) and never scroll: no fade, wheel or drag there. */
const actionsScroll = useMediaQuery("(max-width: 47.99rem)")
const actionStrip = useScrollStrip(() => (actionsScroll.value ? headerActions.value?.$el : null))

const props = withDefaults(
  defineProps<{
    /** Flat items, or sections for grouped nav. Forwarded to LpSidebar. */
    items?: SidebarItem[]
    sections?: SidebarSection[]
    /** Folded nav groups (v-model:collapsed). Forwarded to LpSidebar. */
    collapsed?: string[]
    /** Fold long navs automatically; 0 disables. Forwarded to LpSidebar. */
    autoCollapseAfter?: number
    /** Active item id (v-model) when not using a custom `isActive`. */
    modelValue?: string
    /**
     * The current route path. Enables the built-in prefix-match active test and
     * the derived page title without the host wiring its own `isActive`. Pass
     * `route.path`. Ignored when a custom `isActive` is provided.
     *
     * A new path also places the page in the shell's scroll region: back and
     * forward return to where it was left, a `hash` lands on that anchor
     * (honouring its `scroll-margin-top`), anything else starts at the top.
     */
    path?: string
    /**
     * The current route hash (`route.hash`). With `path` it lands a page on
     * its anchor; a new hash on the same path glides there, after a dialog
     * that started the jump has closed.
     */
    hash?: string
    /**
     * Custom active test (router-driven nav). Overrides `path`/`modelValue`.
     */
    isActive?: (item: SidebarItem) => boolean
    /** Override the header title. Falls back to the active item's label. */
    title?: string
    /**
     * A trail in the header in place of the title, its last crumb the page
     * (which also names the page heading). Short of room on a phone the
     * header's actions give way first (they scroll), then the parent crumbs
     * (down to an ellipsis each), and only then is the page's own name cut.
     */
    breadcrumbs?: Crumb[]
    /** Tailwind breakpoint below which the rail becomes a drawer. */
    mobileBreakpoint?: "sm" | "md" | "lg" | "xl"
    /**
     * The header bar. `"desktop"`: only from `mobileBreakpoint` up, for a phone
     * app whose pages carry their own large title and whose navigation is the
     * bottom bar. `false`: never. Where it is gone `--lp-shell-top` drops it,
     * the burger and the derived title go with it (a page names itself; the
     * drawer still opens from the edge, the bottom bar's More or
     * `openDrawer()`), and with `safeArea` the page keeps clear of the notch.
     */
    header?: boolean | "desktop"
    /** Show the brand/header divider in the rail. */
    divider?: boolean
    /**
     * How the frame is arranged (see shellLayout.ts): `sidebar` (the rail
     * beside everything, the default), `header-first` (the header across the
     * whole width, the rail under it), `topbar` (no rail: the items are links
     * in the header, and the drawer on a phone).
     */
    layout?: ShellLayout
    /** The side the rail stands on. */
    side?: ShellSide
    /** The page as a raised card beside the rail, the header its top edge. */
    inset?: boolean
    /**
     * Classes for the shell's parts: root, rail, header, title, actions, nav
     * (the header's links in `topbar`), page (the page's box: its width,
     * `mx-auto w-full max-w-6xl` by default, and padding) and aside (its
     * width above all).
     */
    ui?: UiOverrides<AppShellPart>
    /**
     * Full-bleed main: render the page slot directly into main with NO
     * scroll-area wrapper and NO padding, so the page owns the whole region
     * (for a canvas / map / graph that fills the viewport and pans internally).
     */
    fullBleed?: boolean
    /**
     * The page takes the whole window: no rail, header, row of sub-pages,
     * bottom bar or aside, for onboarding, sign-in, a pairing or QR screen, a
     * full-screen editor. The page keeps clear of the safe area on every side.
     * Switched, the chrome slides off its edges and fades, and back; nothing
     * is remounted. The shell does not read the router: pass it from the
     * route, `:bare="!!route.meta.bare"`. With `fullBleed` the page also loses
     * its padding.
     */
    bare?: boolean
    /**
     * What scrolls. `"document"` (the default): the window, with the rail,
     * header and bottom bar sticky; a page that filled main with `h-full`
     * grows with its content now, so a page meant to fill the screen asks for
     * `min-h-(--lp-page-height)` or `fullBleed`. `"region"`: the shell is
     * the viewport and the page scrolls inside main. Read once: changing it
     * remounts the page. In `"region"` the window never overscrolls (no glow
     * or stretch on html and body, the root carries `data-scroll="region"`),
     * the region contains its own overscroll, and a page that fits is no
     * scroller at all, so a phone's WebView plays nothing on it.
     *
     * A page's own sticky parts keep clear of the shell's with two variables
     * set inside it: `--lp-shell-top`, how much of the window's top the shell
     * covers (the header, 0 while `headerCollapse` has it away, plus the
     * sub-page row), and `--lp-shell-bottom`, how much of its foot (the bottom
     * bar). Both change as those do, and are 0px in `"region"` and on a
     * `fullBleed` page, where nothing of the shell's lies over the page:
     * `position: sticky; top: var(--lp-shell-top)`. Keep the page's sticky
     * layers under `--z-sticky`, the shell's.
     *
     * A page that fills the window rather than growing with its content (a
     * console, a map) sizes itself with two more: `--lp-page-height`, the
     * height left to the page (the dynamic viewport less the header, sub-page
     * row, banner and bottom bar, or the region's height), and
     * `--lp-content-height`, the same inside the page's padding:
     * `class="h-(--lp-content-height)"`. Inside LpPage, `--lp-body-height` is
     * what is left under its header, tabs and toolbar.
     */
    scroll?: "document" | "region"
    /**
     * While the document scrolls, draw the kit's overlay bar for it
     * (LpPageScrollbar) under the header and above the bottom bar, in place of
     * the browser's, which takes width from the page. `false` keeps the
     * browser's. Where the browser's bars float anyway (phones) it draws none.
     */
    pageScrollbar?: boolean
    /** Loading skeleton for the nav. */
    loading?: boolean
    /** Text overrides: the burger's name and the skip link. */
    labels?: Partial<AppShellLabels>
    /** Icon-only rail (v-model:compact). Forwarded to LpSidebar. */
    compact?: boolean
    /**
     * The folded rail labels its icons: each row a tile, icon over a short
     * label, 84px wide. With `compact` (or `adaptiveNav` folding it) this is
     * the labelled rail. Forwarded to LpSidebar as `compactLabels`.
     */
    compactLabels?: boolean
    /** The rail's row size; `lg` for a short nav. Forwarded to LpSidebar as `size`. */
    railSize?: SidebarSize
    /** The person sizes the rail and folds it to icons. Forwarded to LpSidebar. */
    resizable?: boolean
    /** Rows can be pinned to the top (v-model:pinned). Forwarded to LpSidebar. */
    pinnable?: boolean
    pinned?: string[]
    /** Remember folded groups, width, compact and pins under this key. Forwarded to LpSidebar. */
    persist?: string
    /** Rest time before a row's `preview` card opens. Forwarded to LpSidebar. */
    previewDelay?: number
    /** The key that folds the rail; false turns it off. Forwarded to LpSidebar. */
    compactHotkey?: string | false
    /**
     * The app's contexts — a server, a workspace, a part of the product — each
     * with its own rail. With more than one, the rail's header becomes the
     * switcher between them (v-model:context), and the `logo` slot draws the
     * switcher's face with the current `context` in its props.
     */
    contexts?: AppContext[]
    context?: string
    /** Marks a non-production copy along the top of the rail. Forwarded to LpSidebar. */
    environment?: string | { label: string; tone?: "warning" | "danger" | "action" | "brand" }
    /** The app's hint system; rows with a `hintPage` show unread news as a dot. Forwarded to LpSidebar. */
    hints?: { unreadNews: (page?: string) => readonly unknown[] }
    /**
     * On phones, the main pages along the bottom instead of the burger, with
     * "More" for the rest (it opens the drawer). `true` takes the first four
     * pages, a number that many, a list of ids those pages. Top-level pages
     * only: an id from `children` is ignored, and such a page stays behind "More".
     */
    bottomNav?: boolean | number | string[]
    /**
     * The bottom bar's "More", which opens the drawer. `"auto"`: only when the
     * drawer holds something the bar does not: a page or sub-page left out of
     * it, or the #sidebar-footer, #sidebar-actions, the context switcher or an
     * app's own #sidebar. `true` or `false` forces it.
     */
    bottomMore?: boolean | "auto"
    /**
     * Where `bottomNav` goes on a phone held sideways (PHONE_LANDSCAPE_QUERY).
     * `"rail"` (the default): a column of the same pages on the rail's side,
     * so the short screen keeps its height for the page. `"bar"`: the bar
     * stays along the bottom, for an app whose landscape is laid out around it.
     */
    bottomNavLandscape?: "rail" | "bar"
    /**
     * The header's height: a CSS length, or a number of px (4rem by default),
     * without the safe area, which `safeArea` adds. The rail's own header, the
     * sticky row of sub-pages, `--lp-shell-top` and `--lp-page-height` follow
     * it, and a new value eases in. It is `--lp-header-height` on the shell's root,
     * so a breakpoint can set it from a class instead:
     * `class="lg:[--lp-header-height:2.5rem]"` (a desktop window's title bar).
     */
    headerHeight?: string | number
    /**
     * The header leaves as the page scrolls down and returns on the way up,
     * giving a small screen its height back. A keyboard user tabbing into it
     * brings it back too. A full-bleed page owns its scrolling, so the header
     * stays there.
     */
    headerCollapse?: boolean
    /** A button back to the top of a long page; a number sets how far down it appears, in px. */
    backToTop?: boolean | number
    /** How tight the page sits in main. Unset keeps the shell's own padding. */
    density?: ShellDensity
    /**
     * A new `path` fades the page and the header's title and actions in as one,
     * on the same clock, so actions arriving by teleport do not land apart from
     * their page. Nothing is remounted. Skipped under reduced motion.
     */
    pageTransition?: boolean
    /**
     * Keep the header and the page's end clear of a notch and a home bar
     * (`viewport-fit=cover`). The bottom bar always does.
     */
    safeArea?: boolean
    /**
     * Where a pull that opens the phone drawer may start: `"edge"` (the
     * default), `"anywhere"`, recommended on Android, whose Back gesture owns
     * the screen's edge, or `"off"` for no pull at all (an app that moves by
     * its bottom bar). Forwarded to LpSidebar's drawer; see LpDrawer.
     */
    pullFrom?: PullFrom
    /** Tailwind breakpoint below which the #aside region is hidden. Defaults to `mobileBreakpoint`. */
    asideBreakpoint?: NavBreakpoint
    /**
     * One model for the navigation across widths; see `NavMode`. Below
     * `mobileBreakpoint` it is `bottomNav` or the drawer, as ever; this adds the
     * fold to icons in between and the row of sub-pages where the rail is gone.
     * A `compact` the app controls wins, and a person folding the rail by hand
     * holds until the width crosses into another mode.
     */
    adaptiveNav?: AdaptiveNav
    /**
     * How far the browser's own right-click menu gets through; see
     * `NativeMenuPolicy`. Unset: `lpConfig({ nativeMenu })`, else "allow"
     * (nothing changes). "fallback" and "off" mount LpPageMenu: Back, Forward,
     * Reload, Copy page link and `pageMenuItems` where nothing else has a
     * menu. "off" is for an app embedded in another (a Discord activity).
     */
    nativeMenu?: NativeMenuPolicy
    /** The app's items in the page menu: a list, or a function of what was hit. */
    pageMenuItems?: PageMenuItems
    /** What the page menu's Copy page link copies. Default: the address bar. */
    pageLink?: () => string
  }>(),
  {
    mobileBreakpoint: "lg",
    header: true,
    divider: true,
    layout: "sidebar",
    side: "left",
    scroll: "document",
    pageScrollbar: true,
    bottomMore: "auto",
    bottomNavLandscape: "rail",
    // Unset, not false: an absent boolean would hand the sidebar "expanded"
    // and override the state it remembers.
    compact: undefined,
  },
)

const emit = defineEmits<{
  (e: "update:modelValue", id: string): void
  (e: "update:collapsed", keys: string[]): void
  (e: "select", item: SidebarItem): void
  (e: "update:compact", value: boolean): void
  (e: "update:pinned", ids: string[]): void
  (e: "update:context", id: string): void
  /** The navigation the width settled on, with `adaptiveNav` or without. */
  (e: "nav-mode", mode: NavMode): void
}>()

const switching = computed(() => (props.contexts?.length ?? 0) > 1)

// Normalise items/sections to a flat list for the title computation.
const flatItems = computed<SidebarItem[]>(() =>
  (props.sections ? props.sections.flatMap((s) => s.items) : (props.items ?? [])).flatMap((i) => [i, ...(i.children ?? [])]),
)

// Compared in one spelling, so "/billing/" and "//billing" are "/billing".
const SLASH_RUN = /\/{2,}/g
const TRAILING_SLASH = /(?<=.)\/$/
const cleanPath = computed(() => props.path?.replace(SLASH_RUN, "/").replace(TRAILING_SLASH, ""))

// Default active test: exact match for "/", prefix match (on a segment
// boundary) otherwise — so "/billing" doesn't light up on "/billing-x".
function matchesPath(item: SidebarItem): boolean {
  if (item.id === "/") return cleanPath.value === "/"
  return cleanPath.value === item.id || cleanPath.value!.startsWith(`${item.id}/`)
}

// Only the LONGEST match lights up. A parent whose id prefixes its children —
// "/dcim" over "/dcim/power" — otherwise stays lit alongside whichever child is
// open, and two highlighted items read as two current pages.
function defaultActive(item: SidebarItem): boolean {
  if (props.path == null) return item.id === props.modelValue
  if (!matchesPath(item)) return false
  return !flatItems.value.some(
    (other) =>
      other.id !== item.id &&
      other.id.length > item.id.length &&
      matchesPath(other),
  )
}
const activeTest = computed(() => props.isActive ?? defaultActive)

// Header title: explicit prop wins; else the longest-matching active item's
// label (longest so nested routes resolve to their own entry, not a parent).
const pageTitle = computed(() => {
  if (props.title != null) return props.title
  const test = activeTest.value
  const match = [...flatItems.value]
    .sort((a, b) => b.id.length - a.id.length)
    .find((item) => test(item))
  return match?.label ?? ""
})

// Mobile drawer: also close it on every path change, so href/select navigation
// from a nav item dismisses it.
// Its own state when the app does not bind it: the shell's burger must open
// the drawer either way. v-model:open still controls it from outside.
const drawerOpen = defineModel<boolean>("open", { default: false })
const text = useLabels<AppShellLabels>(
  "appShell",
  { openMenu: "Open menu", skipToContent: "Skip to content", backToTop: "Back to top", aside: "Details", contextNav: "In this section", topNav: "Main" },
  () => props.labels,
)

/*
 * The page scrolls inside the shell's own region, not the window, so the
 * router's scroll behaviour never reaches it: without this a route change from
 * a scrolled page landed mid-way down the next one, and back never returned.
 * A full-bleed page owns its scrolling, so the shell leaves it alone.
 */
const scrollArea = ref<{ viewportEl: HTMLElement | null } | null>(null)
const asideArea = ref<{ viewportEl: HTMLElement | null } | null>(null)
const pageEl = ref<HTMLElement | null>(null)
const bleedId = `lp-shell-bleed-${useId()}`
const mounted = ref(false)
onMounted(() => (mounted.value = true))
const bleeding = computed(() => props.fullBleed && mounted.value)
const documentScroll = props.scroll !== "region"
// The window scrolls the page; a full-bleed page holds the shell to the viewport.
const windowScrolls = computed(() => documentScroll && !props.fullBleed)
const mainId = `lp-main-${useId()}`

// Focus instead of following the hash, which a router would treat as a navigation.
const mainEl = ref<HTMLElement | null>(null)
function skipToMain() {
  mainEl.value?.focus()
}

watch(
  () => props.path,
  () => {
    if (drawerOpen.value) drawerOpen.value = false
    headerCollapsed.value = false
  },
)
function pageScroller(): HTMLElement | null | undefined {
  if (bleeding.value) return null
  if (!documentScroll) return scrollArea.value?.viewportEl
  return (pageEl.value?.ownerDocument.scrollingElement as HTMLElement | null | undefined) ?? null
}
useScrollMemory(
  pageScroller,
  () => props.path,
  () => props.hash,
  "",
  // The sticky header and sub-page row cover the top of the window; a region starts below them.
  () => (documentScroll && !bleeding.value ? (headerEl.value?.offsetHeight ?? 0) + contextRowHeight.value : 0),
)
// The side region keeps its own place on the same address.
useScrollMemory(
  () => asideArea.value?.viewportEl,
  () => props.path,
  () => undefined,
  "aside:",
)

const headerCollapsed = ref(false)
const scrolledFar = ref(false)
/* The page has scrolled under the banner strip: it draws its bottom edge. */
const pageUnder = ref(false)
const backToTopAfter = computed(() => (typeof props.backToTop === "number" ? props.backToTop : BACK_TO_TOP_AFTER_PX))
let lastTop = 0

function onScrolled(top: number, max: number) {
  pageUnder.value = top > 0
  if (!props.headerCollapse && !props.backToTop) return
  if (props.headerCollapse) headerCollapsed.value = headerCollapsedAfter(headerCollapsed.value, lastTop, top, max)
  scrolledFar.value = top > backToTopAfter.value
  lastTop = top
}
function onMainScroll(event: Event) {
  const view = event.target as HTMLElement
  onScrolled(view.scrollTop, view.scrollHeight - view.clientHeight)
}
function onWindowScroll() {
  const view = pageScroller()
  if (view) onScrolled(view.scrollTop, view.scrollHeight - view.clientHeight)
}

const headerHidden = computed(() => headerCollapsed.value && !bleeding.value)
/* The bar is there at this width at all (`header`); before mount, the wide answer, as the rail. */
const headerShown = computed(() => props.header === true || (props.header === "desktop" && navMode.value !== "bottom" && navMode.value !== "drawer"))
/* Where the bar is gone, the page's top keeps clear of a notch itself. */
const SAFE_TOP_BELOW: Record<NonNullable<typeof props.mobileBreakpoint>, string> = {
  sm: "pt-(--lp-safe-top) sm:pt-0",
  md: "pt-(--lp-safe-top) md:pt-0",
  lg: "pt-(--lp-safe-top) lg:pt-0",
  xl: "pt-(--lp-safe-top) xl:pt-0",
}
/* A bare page keeps clear of the safe area on every side; the padding eases with the chrome. */
const mainSafe = computed(() => [
  bareSeen.value && "transition-[padding] duration-(--duration-medium) ease-(--ease-settle) motion-reduce:transition-none",
  props.bare ? "pt-(--lp-safe-top) pr-(--lp-safe-right) pb-(--lp-safe-bottom) pl-(--lp-safe-left)" : mainSafeTop.value,
])
const mainSafeTop = computed(() => {
  if (!props.safeArea || props.header === true) return undefined
  return props.header === false ? "pt-(--lp-safe-top)" : SAFE_TOP_BELOW[props.mobileBreakpoint]
})
/* Read through the variable, so a class on the root sets it as well as the prop. */
const HEADER_HEIGHT = "var(--lp-header-height, 4rem)"
const headerSize = computed(() => (props.safeArea ? `calc(${HEADER_HEIGHT} + var(--lp-safe-top))` : HEADER_HEIGHT))

/*
 * A full-bleed page shrinks the document to the viewport, which loses the
 * place; it is taken back on the way out, unless the page changed in between.
 *
 * No scroll-padding-top on the document for the sticky header: with it the
 * browser counts the header as covered by itself, and a control in it taking
 * focus scrolled the page (by 350 px, measured). Anchors get the header's
 * height from scroll memory instead.
 */
let bleedTop: number | undefined
watch(
  () => props.path,
  () => (bleedTop = undefined),
)
watch(bleeding, (bleed) => {
  if (!documentScroll) return
  const view = pageEl.value?.ownerDocument.scrollingElement
  if (!view) return
  if (bleed) bleedTop = view.scrollTop
  else if (bleedTop !== undefined) {
    const top = bleedTop
    bleedTop = undefined
    void nextTick(() => view.scrollTo({ top, behavior: "instant" }))
  }
})
/*
 * What the shell's sticky bars cover of the window, for the page: the sub-page
 * row's height (it sits under the header) and the bottom bar's (0 where hidden).
 */
const bottomBarEl = ref<{ $el: HTMLElement } | null>(null)
const bottomBarHeight = ref(0)
useResizeObserver(
  () => (bottomBarEl.value?.$el?.nodeType === 1 ? bottomBarEl.value.$el : null),
  (_, el) => (bottomBarHeight.value = (el as HTMLElement).offsetHeight),
  { immediate: true },
)
/* The `player` slot's bar stands over the bottom navigation and counts as part of the window's covered foot. */
const playerEl = ref<HTMLElement | null>(null)
const playerHeight = ref(0)
useResizeObserver(playerEl, (_, el) => (playerHeight.value = (el as HTMLElement).offsetHeight), { immediate: true })
const contextRowEl = ref<HTMLElement | null>(null)
const contextRowHeight = ref(0)

/*
 * The height a page may fill, for a page that wants the window rather than
 * its content's height (a console, a map beside a list): `--lp-page-height`
 * is the page box's, `--lp-content-height` the same inside the page's own
 * padding. While the window scrolls it is the dynamic viewport less what the
 * shell keeps over it (header, sub-page row, banner, bottom bar), so it
 * follows a phone's browser bars and a collapsing header; in a region or full
 * bleed it is the region's measured height.
 */
const bannerEl = ref<HTMLElement | null>(null)
const bannerHeight = ref(0)
useResizeObserver(bannerEl, (_, el) => (bannerHeight.value = (el as HTMLElement).offsetHeight), { immediate: true })
const regionHeight = ref(0)
useResizeObserver(
  () => (windowScrolls.value ? null : mainEl.value),
  (_, el) => (regionHeight.value = (el as HTMLElement).clientHeight),
  { immediate: true },
)
const pagePadding = ref(0)
const paddedEl = (): HTMLElement | null => {
  if (bleeding.value) return null
  if (documentScroll) return pageEl.value
  const content = scrollArea.value?.viewportEl?.querySelector('[data-part="content"]')
  return isHTMLElement(content) ? content : null
}
useResizeObserver(paddedEl, (_, el) => {
  const style = nodeWindow(el).getComputedStyle(el)
  pagePadding.value = (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0)
}, { immediate: true })
watch(bleeding, (on) => on && (pagePadding.value = 0))
const pageHeightVars = computed(() => {
  const page = windowScrolls.value
    ? `calc(100dvh - var(--lp-shell-top) - var(--lp-shell-bottom) - ${bannerHeight.value}px)`
    : `${Math.max(0, regionHeight.value - bannerHeight.value)}px`
  return { "--lp-page-height": page, "--lp-content-height": `calc(var(--lp-page-height) - ${pagePadding.value}px)` }
})

let releaseDocument: (() => void) | undefined
onMounted(() => {
  if (!documentScroll || !pageEl.value) return
  const win = nodeWindow(pageEl.value)
  win.addEventListener("scroll", onWindowScroll, { passive: true })
  releaseDocument = () => win.removeEventListener("scroll", onWindowScroll)
})
onBeforeUnmount(() => releaseDocument?.())

function scrollToTop() {
  const view = pageScroller()
  if (!view) return
  view.scrollTo({ top: 0, behavior: prefersReducedMotion(nodeWindow(view)) ? "instant" : "smooth" })
  // The button is about to leave, and focus must not leave with it.
  mainEl.value?.focus()
}

const headerClass = computed(() =>
  mergeClass(
    "relative flex h-(--lp-header-height,4rem) shrink-0 items-center gap-3 border-b border-line bg-surface px-4 md:px-6",
    windowScrolls.value && `${STICKY} top-0`,
    (props.headerCollapse || props.headerHeight !== undefined) &&
      (windowScrolls.value ? "transition-[transform,height]" : "transition-[margin-top,height]") + " duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none",
    props.header === false && "hidden",
    props.header === "desktop" && NAV_VISIBLE[props.mobileBreakpoint],
    props.safeArea &&
      "h-[calc(var(--lp-header-height,4rem)+var(--lp-safe-top))] pt-[var(--lp-safe-top)] pl-[max(1rem,var(--lp-safe-left))] pr-[max(1rem,var(--lp-safe-right))] md:pl-[max(1.5rem,var(--lp-safe-left))] md:pr-[max(1.5rem,var(--lp-safe-right))]",
    props.safeArea && navRail.value && (props.side === "right" ? "pr-4 md:pr-6" : "pl-4 md:pl-6"),
  ),
)
const pageClass = computed(() =>
  mergeClass(
    DENSITY_CLASS[props.density ?? "comfortable"],
    "mx-auto w-full max-w-6xl",
    props.safeArea && (!props.bottomNav || navRail.value) && "pb-[calc(1.5rem+var(--lp-safe-bottom))]",
  ),
)

// Fades on one clock, read from the page's own tokens. Post flush: a teleported
// action arrives with the render that brought the page.
const headerEl = ref<HTMLElement | null>(null)
/*
 * Below md a trail keeps room for itself whole, up to 60% of the bar (past
 * that its parents fold, then the page's name is cut); the actions scroll in
 * what is left. Without it the actions held two thirds and the page read
 * "Forms > S".
 */
const crumbFloor = ref(0)
let crumbRuler: HTMLCanvasElement | null = null
function measureCrumbs() {
  const header = headerEl.value
  const items = [...(header?.querySelectorAll<HTMLElement>("[data-part=breadcrumbs] [data-part=item]") ?? [])]
  const last = items.at(-1)
  if (!header || !last || nodeWindow(header).matchMedia("(min-width: 48rem)").matches) {
    crumbFloor.value = 0
    return
  }
  const view = nodeWindow(header)
  const gap = parseFloat(view.getComputedStyle(last.parentElement!).columnGap) || 0
  crumbRuler ??= view.document.createElement("canvas")
  const ctx = crumbRuler.getContext("2d")
  if (!ctx) return
  const whole = (item: HTMLElement, label: string) => {
    const text = item.querySelector<HTMLElement>("[data-lp-rolling-text]") ?? item
    const s = view.getComputedStyle(text)
    ctx.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
    return text.getBoundingClientRect().left - item.getBoundingClientRect().left + ctx.measureText(label).width
  }
  const trail = items.reduce((sum, item, i) => sum + whole(item, props.breadcrumbs?.[i]?.label ?? ""), 0)
  const need = trail + gap * (items.length - 1) + 4
  crumbFloor.value = Math.ceil(Math.min(need, header.clientWidth * 0.6))
}
useResizeObserver(headerEl, measureCrumbs)
let crumbFonts: FontFaceSet | null = null
onMounted(() => {
  crumbFonts = headerEl.value ? nodeWindow(headerEl.value).document.fonts ?? null : null
  crumbFonts?.addEventListener("loadingdone", measureCrumbs)
})
onBeforeUnmount(() => crumbFonts?.removeEventListener("loadingdone", measureCrumbs))
watch(() => props.breadcrumbs?.map((c) => c.label).join("\u0000"), () => {
  if (typeof window !== "undefined") void nextTick(() => requestAnimationFrame(measureCrumbs))
}, { immediate: true, flush: "post" })
const bleedEl = ref<HTMLElement | null>(null)

/*
 * Only what the new page changed fades. The whole bar used to fade from 0 on
 * every path, so a search box, a bell, a theme switch or a title that stayed
 * the same blinked on each tab. A part of the bar is compared by what it
 * shows: its text and the shape of what is in it (tags, parts, labels), not
 * its classes, which hover and state move on their own.
 */
function headerParts(): HTMLElement[] {
  return [...(headerEl.value?.querySelectorAll<HTMLElement>(":scope > :not(button)") ?? [])]
}
function shownAs(el: HTMLElement): string {
  const shape = [...el.querySelectorAll("*")]
    .map((node) => `${node.tagName}:${node.getAttribute("data-part") ?? ""}:${node.getAttribute("aria-label") ?? ""}`)
    .join("|")
  return `${el.textContent ?? ""}\u0000${shape}`
}
let headerBefore = new Map<HTMLElement, string>()
watch(
  () => props.path,
  () => {
    headerBefore = new Map(headerParts().map((el) => [el, shownAs(el)]))
  },
  { flush: "pre" },
)
watch(
  () => props.path,
  () => {
    const before = headerBefore
    headerBefore = new Map()
    const content = bleeding.value ? bleedEl.value : documentScroll ? pageEl.value : scrollArea.value?.viewportEl
    if (!props.pageTransition || !content || prefersReducedMotion(nodeWindow(content))) return
    const timing = { duration: durationToken("duration-medium", undefined, content), easing: easingToken("ease-settle", undefined, content) }
    // Title and actions that changed; the burger is the frame, not the page.
    const changed = headerParts().filter((el) => before.get(el) !== shownAs(el))
    for (const el of [content, ...changed]) el.animate({ opacity: [0, 1] }, timing)
  },
  { flush: "post" },
)

const slots = useSlots()

/*
 * `bare`: the chrome leaves by sliding off its own edge. Each part pulls a
 * negative margin as large as itself on the side it stands on, so its grid
 * track narrows to nothing and the page widens into the room on the same
 * clock, then it is hidden (v-show). Back, it is shown and the margin runs the
 * other way. A switch mid-way starts from where the margin and fade are.
 */
const away = ref(!!props.bare)
const bareSeen = ref(!!props.bare)
const railEl = ref<HTMLElement | null>(null)
const asideEl = ref<HTMLElement | null>(null)
type ChromeEdge = "marginTop" | "marginBottom" | "marginInlineStart" | "marginInlineEnd"
const CSS_EDGE: Record<ChromeEdge, string> = {
  marginTop: "margin-top",
  marginBottom: "margin-bottom",
  marginInlineStart: "margin-inline-start",
  marginInlineEnd: "margin-inline-end",
}
function chromeParts(): [HTMLElement, ChromeEdge, number][] {
  const parts: [HTMLElement | null | undefined, ChromeEdge, "w" | "h"][] = [
    [railEl.value, props.side === "right" ? "marginInlineEnd" : "marginInlineStart", "w"],
    [headerEl.value, "marginTop", "h"],
    [contextRowEl.value, "marginTop", "h"],
    [
      bottomBarEl.value?.$el?.nodeType === 1 ? bottomBarEl.value.$el : null,
      navRail.value ? (props.side === "right" ? "marginInlineEnd" : "marginInlineStart") : "marginBottom",
      navRail.value ? "w" : "h",
    ],
    [asideEl.value, "marginInlineEnd", "w"],
  ]
  return parts.flatMap(([el, edge, axis]) => {
    if (!el) return []
    const size = axis === "w" ? el.offsetWidth : el.offsetHeight
    return size > 0 ? [[el, edge, size] as [HTMLElement, ChromeEdge, number]] : []
  })
}
let chromeRun: Animation[] = []
let chromeTurn = 0
async function slideChrome(leaving: boolean) {
  const turn = ++chromeTurn
  const root = mainEl.value
  const still = !root || !mounted.value || prefersReducedMotion(nodeWindow(root))
  const from = new Map(
    chromeRun.map((run) => {
      const el = (run.effect as KeyframeEffect).target as HTMLElement
      const style = nodeWindow(el).getComputedStyle(el)
      return [el, { margin: style.getPropertyValue(CSS_EDGE[run.id as ChromeEdge]), opacity: style.opacity }]
    }),
  )
  for (const run of chromeRun) run.cancel()
  chromeRun = []
  if (leaving) {
    const focused = root?.ownerDocument.activeElement
    if (focused && chromeParts().some(([el]) => el.contains(focused))) root?.focus()
    drawerOpen.value = false
  } else {
    away.value = false
    await nextTick()
    if (turn !== chromeTurn) return
  }
  if (still) {
    away.value = leaving
    return
  }
  const timing = { duration: durationToken("duration-medium", undefined, root), easing: easingToken("ease-settle", undefined, root) }
  chromeRun = chromeParts().map(([el, edge, size]) => {
    const gone = { [edge]: `${-size}px`, opacity: 0 }
    const here = { [edge]: "0px", opacity: 1 }
    const start = from.get(el)
    const first = start ? { [edge]: start.margin, opacity: Number(start.opacity) } : leaving ? here : gone
    const run = el.animate([first, leaving ? gone : here], { ...timing, fill: leaving ? "forwards" : "none" })
    run.id = edge
    return run
  })
  if (!leaving) return
  await Promise.all(chromeRun.map((run) => run.finished.catch(() => undefined)))
  if (turn !== chromeTurn) return
  away.value = true
  await nextTick()
  if (turn !== chromeTurn) return
  for (const run of chromeRun) run.cancel()
  chromeRun = []
}
watch(
  () => !!props.bare,
  (bare) => {
    if (bare) bareSeen.value = true
    void slideChrome(bare)
  },
)
const hasAside = computed(() => !!slots.aside)
const ASIDE_VISIBLE: Record<NavBreakpoint, string> = {
  sm: "hidden sm:flex",
  md: "hidden md:flex",
  lg: "hidden lg:flex",
  xl: "hidden xl:flex",
  "2xl": "hidden 2xl:flex",
}
const asideClasses = computed(() =>
  mergeClass(
    "min-h-0 w-80 flex-col border-l border-line bg-surface",
    windowScrolls.value &&
      "sticky top-(--lp-shell-top) h-[calc(100dvh-var(--lp-shell-top))] self-start transition-[top,height] duration-[var(--duration-medium)] ease-[var(--ease-settle)]",
    ASIDE_VISIBLE[props.asideBreakpoint ?? props.mobileBreakpoint],
  ),
)

/*
 * The frame is one grid of named areas (shellLayout.ts): every region keeps
 * its place in the markup whatever the layout, so switching it, or an aside
 * coming and going, never remounts the page. An area nothing fills takes no
 * room.
 */
/* The phone rail runs the window's full height whatever the layout, the header beside it. */
const grid = computed(() => shellGrid(navRail.value ? "sidebar" : props.layout, props.side))
const rootStyle = computed(() => ({
  gridTemplateAreas: grid.value.areas,
  gridTemplateColumns: grid.value.columns,
  gridTemplateRows: SHELL_ROWS,
  ...(props.headerHeight === undefined ? {} : { "--lp-header-height": typeof props.headerHeight === "number" ? `${props.headerHeight}px` : props.headerHeight }),
  ...shellVars.value,
  ...pageHeightVars.value,
}))
const inset = computed(() => (props.inset && props.layout !== "topbar" ? insetClasses(props.side, props.layout) : null))
/* In the header rather than the rail: the brand and the context switcher, where there is no rail beside the header. */
const brandInHeader = computed(() => props.layout !== "sidebar")

const ui = useUi<AppShellPart>(
  "appShell",
  () => ({
    root: windowScrolls.value ? "grid min-h-dvh overflow-x-clip bg-surface text-ink" : "grid h-dvh overflow-hidden bg-surface text-ink",
    rail: mergeClass(railSticky(props.layout, windowScrolls.value), "shrink-0", props.layout === "topbar" && "hidden"),
    header: mergeClass(headerClass.value, inset.value?.header),
    title: "truncate text-lg font-semibold",
    // While the strip scrolls (below md) it clips on both axes, and a count
    // badge hanging off a button's corner (a bell's `-right-1 -top-1`) read
    // as overflow: the strip faded its right edge and cut the badge's top.
    // Six px of padding hold such corners inside, and the same negative
    // margin on its wrapper keeps the strip where it was.
    actions: "lp-strip-fade flex min-w-0 items-center gap-2 overflow-x-auto lp-scrollbar-none py-1.5 pr-1.5 md:py-0 md:pr-0 md:shrink-0 md:overflow-visible",
    nav: `${NAV_VISIBLE[props.mobileBreakpoint]} lp-strip-fade lp-scrollbar-none min-w-0 flex-1 items-center gap-1 overflow-x-auto`,
    page: pageClass.value,
    aside: asideClasses.value,
    // When the window scrolls it holds under the header, as the context nav does.
    /*
     * LpBanner is a translucent tint (the tone's quiet panel), which is right
     * on a page and wrong on a strip the page scrolls under: the text showed
     * through it. The strip lays the shell's own surface beneath the tint, as
     * the header does, so the banner reads the same as at rest and nothing
     * shows through; once the page is under it, a line and a soft shadow say
     * where it ends. Empty (every banner folded away) it draws nothing.
     */
    banner: mergeClass(
      "flex shrink-0 flex-col bg-surface transition-shadow duration-(--duration-fast) empty:shadow-none motion-reduce:transition-none",
      windowScrolls.value && "sticky z-(--z-sticky) top-(--lp-shell-header)",
      pageUnder.value && "shadow-[0_1px_0_var(--color-line),0_8px_16px_-12px_rgb(0_0_0/0.35)]",
    ),
  }),
  () => props.ui,
)

// One width rather than a media query per breakpoint: those report one by one,
// so a jump across two passed through a mode the window was never in.
const view = useView()
const width = ref(0)
const measureWidth = () => (width.value = viewWindow(view.value).innerWidth)
onMounted(() => {
  measureWidth()
  viewWindow(view.value).addEventListener("resize", measureWidth)
})
onBeforeUnmount(() => viewWindow(view.value).removeEventListener("resize", measureWidth))

// Before mount there is no width: a server render is the plain rail.
const navMode = computed<NavMode>(() =>
  mounted.value
    ? resolveNavMode((breakpoint) => width.value >= NAV_BREAKPOINT_PX[breakpoint], {
        mobileBreakpoint: props.mobileBreakpoint,
        bottomNav: !!props.bottomNav,
        compactBelow: props.adaptiveNav?.compactBelow,
      })
    : "rail",
)
watch(navMode, (mode) => emit("nav-mode", mode))

/* The bottom bar stood up as a rail: a phone on its side, where the bar would show. */
const phoneLandscape = usePhoneLandscape()
const navRail = computed(() => props.bottomNavLandscape === "rail" && phoneLandscape.value && navMode.value === "bottom")
/*
 * The bar or the rail, arriving at its new place, slides in from its edge: a
 * margin as large as itself runs to zero, so its grid track grows from nothing
 * and the page eases out of the way on the same clock (as `bare` does). Not
 * on the first render, where the place is decided before anything was shown.
 */
let railReady = false
onMounted(() => requestAnimationFrame(() => (railReady = true)))
watch(
  navRail,
  (rail) => {
    const el = bottomBarEl.value?.$el
    if (!railReady || away.value || !isHTMLElement(el) || prefersReducedMotion(nodeWindow(el))) return
    const edge = rail ? (props.side === "right" ? "marginInlineEnd" : "marginInlineStart") : "marginBottom"
    const size = rail ? el.offsetWidth : el.offsetHeight
    if (!size) return
    const timing = { duration: durationToken("duration-medium", undefined, el), easing: easingToken("ease-settle", undefined, el) }
    el.animate([{ [edge]: `${-size}px`, opacity: 0 }, { [edge]: "0px", opacity: 1 }], timing)
  },
  { flush: "post" },
)

// What a person chose by hand, for as long as the width stays in this mode.
const handCompact = ref<boolean | undefined>()
watch(navMode, () => (handCompact.value = undefined))
const railCompact = computed(() => props.compact ?? handCompact.value ?? (navMode.value === "compact" ? true : undefined))
function onCompact(value: boolean) {
  if (props.adaptiveNav) handCompact.value = value
  emit("update:compact", value)
}

const contextItems = computed(() => (props.adaptiveNav?.contextNav ? contextNavItems(topItems.value, activeTest.value) : []))
const contextVisible = computed(
  () =>
    !away.value &&
    (navMode.value === "bottom" || navMode.value === "drawer") &&
    (contextItems.value.length > 0 || (!!slots["context-nav"] && !!props.adaptiveNav?.contextNav)),
)
// The row is the app's own slot or the shell's, so it is found where it renders: right after the header.
watch(
  [contextVisible, mounted],
  () => {
    const next = headerEl.value?.nextElementSibling
    contextRowEl.value = contextVisible.value && isHTMLElement(next) && next !== mainEl.value ? next : null
    if (!contextRowEl.value) contextRowHeight.value = 0
  },
  { flush: "post" },
)
useResizeObserver(contextRowEl, (_, el) => (contextRowHeight.value = (el as HTMLElement).offsetHeight), { immediate: true })

function onSelect(item: SidebarItem) {
  emit("select", item)
}
function onModel(id: string) {
  emit("update:modelValue", id)
}

const burgerHidden: Record<NonNullable<typeof props.mobileBreakpoint>, string> = {
  sm: "sm:hidden",
  md: "md:hidden",
  lg: "lg:hidden",
  xl: "xl:hidden",
}
const burgerClass = computed(() => (props.bottomNav ? "hidden" : burgerHidden[props.mobileBreakpoint]))
/* A top link renders as the app's router link, an anchor, or a button for an item that only selects. */
const linkComponent = useLinkComponent()
function topLink(item: SidebarItem) {
  return resolveLink(linkComponent.value, { to: item.to, href: item.href }) ?? { is: "button", props: { type: "button" } }
}
/* The header's links (topbar): from the width where the rail would show, the burger's opposite. */
const NAV_VISIBLE: Record<NonNullable<typeof props.mobileBreakpoint>, string> = {
  sm: "hidden sm:flex",
  md: "hidden md:flex",
  lg: "hidden lg:flex",
  xl: "hidden xl:flex",
}

const topItems = computed<SidebarItem[]>(() => (props.sections ? props.sections.flatMap((s) => s.items) : (props.items ?? [])))
const bottomItems = computed<SidebarItem[]>(() => {
  const want = props.bottomNav
  if (!want) return []
  if (Array.isArray(want)) return want.map((id) => topItems.value.find((i) => i.id === id)).filter((i): i is SidebarItem => !!i)
  return topItems.value.slice(0, want === true ? 4 : want)
})
const moreActive = computed(() => {
  const shown = new Set(bottomItems.value.map((i) => i.id))
  return flatItems.value.some((i) => !shown.has(i.id) && activeTest.value(i)) && !bottomItems.value.some((i) => activeTest.value(i))
})
const moreShown = computed(() =>
  bottomMoreShown(props.bottomMore, flatItems.value, bottomItems.value, !!(slots["sidebar-top"] || slots["sidebar-footer"] || slots["sidebar-actions"] || slots.sidebar) || switching.value),
)
function onBottom(item: SidebarItem) {
  onModel(item.id)
  onSelect(item)
}

/*
 * A group's panel in the topbar is a list of links: ↑ ↓ Home End walk them,
 * Tab past either end closes it and goes on from the group's button (no trap),
 * and following a link closes it with focus back on the button.
 */
const openGroup = ref<string | null>(null)
const groupTriggers = new Map<string, HTMLElement | null>()
function leaveGroup(id: string) {
  openGroup.value = null
  groupTriggers.get(id)?.focus()
}
function onGroupKeydown(event: KeyboardEvent, id: string) {
  const nav = event.currentTarget as HTMLElement
  const links = [...nav.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")]
  const at = links.indexOf(nav.ownerDocument.activeElement as HTMLElement)
  const go = (i: number) => {
    event.preventDefault()
    links[(i + links.length) % links.length]?.focus()
  }
  if (event.key === "ArrowDown") go(at + 1)
  else if (event.key === "ArrowUp") go(at - 1)
  else if (event.key === "Home") go(0)
  else if (event.key === "End") go(links.length - 1)
  else if (event.key === "Tab" && ((event.shiftKey && at === 0) || (!event.shiftKey && at === links.length - 1))) {
    // Focus goes to the button now; the browser's own Tab then moves on from it.
    leaveGroup(id)
  }
}

// Expose the burger trigger so a host can omit its own header entirely.
const _openDrawer = () => (drawerOpen.value = true)
defineExpose({ openDrawer: _openDrawer, navMode, navRail })

// In region mode the shell claims the full viewport height, which is wrong when it is embedded in a page that already has a header of its own.
// The document mode clips sideways with `clip`, not `hidden`: a hidden overflow would make the root the sticky children's scroller.
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

/*
 * What stays in view while the window scrolls the page. The header sits on
 * top; the row of sub-pages sits under it and follows it out when it
 * collapses (--lp-shell-header is how much of the header is showing).
 *
 * Two variables are the page's to use (documented on `scroll`), and set in
 * every mode, so `var(--lp-shell-top)` never needs a fallback:
 * --lp-shell-top is how much of the window's top the shell covers (header
 * plus sub-page row), --lp-shell-bottom how much of its foot (the bottom
 * bar and the player over it). Both are 0px where the page scrolls in its own region or is full bleed.
 */
const STICKY = "sticky z-(--z-sticky)"
const shellHeader = computed(() => (headerHidden.value || !headerShown.value || props.bare ? "0px" : headerSize.value))
const shellVars = computed(() =>
  windowScrolls.value
    ? {
        "--lp-shell-header": shellHeader.value,
        "--lp-shell-top": `calc(${shellHeader.value} + ${contextRowHeight.value}px)`,
        "--lp-shell-bottom": props.bare ? "0px" : `${(navRail.value ? 0 : bottomBarHeight.value) + playerHeight.value}px`,
      }
    : { "--lp-shell-header": "0px", "--lp-shell-top": "0px", "--lp-shell-bottom": "0px" },
)
const BACK_TO_TOP_ABOVE_BAR: Record<NavBreakpoint, string> = {
  sm: "bottom-[calc(4.5rem+var(--lp-safe-bottom))] sm:bottom-[calc(1rem+var(--lp-safe-bottom))]",
  md: "bottom-[calc(4.5rem+var(--lp-safe-bottom))] md:bottom-[calc(1rem+var(--lp-safe-bottom))]",
  lg: "bottom-[calc(4.5rem+var(--lp-safe-bottom))] lg:bottom-[calc(1rem+var(--lp-safe-bottom))]",
  xl: "bottom-[calc(4.5rem+var(--lp-safe-bottom))] xl:bottom-[calc(1rem+var(--lp-safe-bottom))]",
  "2xl": "bottom-[calc(4.5rem+var(--lp-safe-bottom))] 2xl:bottom-[calc(1rem+var(--lp-safe-bottom))]",
}
/* Over the player's bar, when there is one. */
const backToTopLift = computed(() => (windowScrolls.value && playerHeight.value ? { marginBottom: `${playerHeight.value}px` } : undefined))
/* It rises into its place and sinks back; over a player that comes, it is carried up with it. */
const BACK_TO_TOP = {
  enterActiveClass: "transition-[opacity,scale,translate] duration-(--duration-slow) ease-(--ease-settle) motion-reduce:transition-none",
  leaveActiveClass: "pointer-events-none transition-[opacity,scale,translate] duration-(--duration-medium) ease-(--ease-swell) motion-reduce:transition-none",
  enterFromClass: "translate-y-3 scale-75 opacity-0",
  leaveToClass: "translate-y-3 scale-75 opacity-0",
} as const
const backToTopClass = computed(() =>
  windowScrolls.value
    ? ["fixed right-6 z-(--z-sticky)", props.bottomNav && !props.bare && !navRail.value ? BACK_TO_TOP_ABOVE_BAR[props.mobileBreakpoint] : "bottom-[calc(1rem+var(--lp-safe-bottom))]"]
    : "absolute bottom-[calc(1rem+var(--lp-safe-bottom))] right-6",
)
</script>

<template>
  <div
    :class="rootClass"
    :style="rootStyle"
    :data-layout="layout"
    :data-side="side"
    :data-inset="inset ? '' : undefined"
    :data-scroll="documentScroll ? undefined : 'region'"
    data-lp-app-shell
    data-part="root"
    v-bind="rest">
    <a
      :href="`#${mainId}`"
      @click.prevent="skipToMain"
      class="sr-only z-(--z-toast) rounded-control bg-surface-raised px-3 py-2 text-sm font-medium text-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:outline-none focus:ring-2 focus:ring-ring"
    >
      {{ text.skipToContent }}
    </a>
    <!-- The rail's own box: a viewport-tall sticky column while the window
         scrolls the page, and no box at all (contents) in the region frame,
         where the rail is the frame's full height already. -->
    <div v-show="!away" ref="railEl" :class="ui.rail" :inert="bare || undefined" style="grid-area: sidebar" data-part="rail">
    <!-- #sidebar is the app's own rail, in place of LpSidebar; it is given
         the drawer's state for a phone. -->
    <slot name="sidebar" :open="drawerOpen" :set-open="(v: boolean) => (drawerOpen = v)" :compact="railCompact" :is-active="activeTest">
    <LpSidebar
      :model-value="modelValue"
      :items="items"
      :sections="sections"
      :is-active="activeTest"
      :open="drawerOpen"
      responsive
      edge-open
      :pull-from="pullFrom"
      :mobile-breakpoint="mobileBreakpoint"
      :divider="divider"
      :loading="loading"
      :collapsed="collapsed"
      :auto-collapse-after="autoCollapseAfter"
      :compact="railCompact"
      :compact-labels="compactLabels"
      :size="railSize"
      :title="brandInHeader ? '' : undefined"
      :resizable="resizable"
      :pinnable="pinnable"
      :pinned="pinned"
      :persist="persist"
      :preview-delay="previewDelay"
      :compact-hotkey="compactHotkey"
      :environment="environment"
      :hints="hints"
      :side="side"
      class="shrink-0"
      :class="inset ? 'border-transparent bg-transparent' : ''"
      @update:model-value="onModel"
      @update:compact="onCompact"
      @update:pinned="(v) => emit('update:pinned', v)"
      @update:open="(v) => (drawerOpen = v)"
      @update:collapsed="(v) => emit('update:collapsed', v)"
      @select="onSelect"
    >
      <template v-if="switching && !brandInHeader" #header="{ compact: folded }">
        <LpContextSwitcher
          :contexts="contexts!"
          :model-value="context"
          :compact="folded"
          @update:model-value="(id) => emit('update:context', id)"
        >
          <template v-if="$slots.logo" #default="{ context: shown }">
            <slot name="logo" :compact="folded" :context="shown" />
          </template>
        </LpContextSwitcher>
      </template>
      <template v-else-if="$slots.logo && !brandInHeader" #header="{ compact: folded }">
        <slot name="logo" :compact="folded" :context="contexts?.[0]" />
      </template>
      <template v-if="$slots['sidebar-top']" #top="{ compact: folded }">
        <slot name="sidebar-top" :compact="folded" />
      </template>
      <template v-if="$slots['sidebar-actions']" #actions>
        <slot name="sidebar-actions" />
      </template>
      <template v-if="$slots['sidebar-footer']" #footer="{ compact: folded }">
        <slot name="sidebar-footer" :compact="folded" />
      </template>
      <template v-if="$slots['sidebar-item']" #item="slotProps">
        <slot name="sidebar-item" v-bind="slotProps" />
      </template>
    </LpSidebar>
    </slot>
    </div>

      <!-- `relative` so a consumer can centre something — section tabs, a
           search box — against the WHOLE bar. Centring it inside the title
           block instead makes its position depend on how wide the actions are,
           so the tabs slide sideways every time a button appears: measured at
           59 px off centre with two actions and 77 px with three, which reads
           as the navigation drifting rather than the page changing. -->
      <header
        v-show="!away"
        ref="headerEl"
        :inert="bare || undefined"
        :class="ui.header"
        style="grid-area: header"
        data-part="header"
        :style="headerHidden ? (windowScrolls ? { transform: 'translateY(-100%)' } : { marginTop: `calc(-1 * ${headerSize})` }) : undefined"
        @focusin="headerCollapsed = false"
      >
        <!-- #header is the whole bar's content, the app's own; the bar itself
             (its place, its stickiness, its collapse) stays the shell's. -->
        <slot name="header" :open-menu="() => (drawerOpen = true)" :title="pageTitle">
        <LpButton
          :class="burgerClass"
          variant="ghost"
          size="sm"
          square
          :aria-label="text.openMenu"
          @click="drawerOpen = true"
        >
          <LpIcon name="lucide:menu" :size="18" />
        </LpButton>

        <!-- Without a rail beside the header, the brand stands at its start. -->
        <template v-if="brandInHeader">
          <LpContextSwitcher
            v-if="switching"
            :contexts="contexts!"
            :model-value="context"
            @update:model-value="(id) => emit('update:context', id)"
          >
            <template v-if="$slots.logo" #default="{ context: shown }">
              <slot name="logo" :compact="false" :context="shown" />
            </template>
          </LpContextSwitcher>
          <div v-else-if="$slots.logo" class="flex shrink-0 items-center">
            <slot name="logo" :compact="false" :context="contexts?.[0]" />
          </div>
        </template>
        <slot name="header-start" />

        <!-- topbar: the items as links in the bar, where the rail would have been. -->
        <nav v-if="layout === 'topbar'" :class="ui.nav" :aria-label="text.topNav" data-part="nav">
          <template v-for="item in topItems" :key="item.id">
            <!-- A group opens its pages in a panel under it: the rail is hidden in topbar, so they had no way in. -->
            <LpPopover
              v-if="item.children?.length"
              :open="openGroup === item.id"
              align="start"
              panel-class="w-56 p-1"
              @update:open="(o?: boolean) => (openGroup = o ? item.id : null)"
            >
              <template #trigger>
                <button
                  :ref="(el) => groupTriggers.set(item.id, el as HTMLElement | null)"
                  type="button"
                  :disabled="item.disabled"
                  class="relative inline-flex h-8 items-center gap-1.5 rounded-control px-2.5 text-sm font-medium outline-none lp-state focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55 data-[state=open]:bg-ink/[0.05]"
                  :class="item.children.some((c) => activeTest(c)) ? 'bg-brand-soft text-brand' : 'text-muted hover:bg-ink/[0.05] hover:text-ink'"
                >
                  <LpIcon v-if="item.icon" :name="item.icon" :size="15" />
                  {{ item.label }}
                  <LpIcon name="lucide:chevron-down" :size="13" class="transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] [[data-state=open]>&]:rotate-180" />
                </button>
              </template>
              <nav class="flex flex-col" :aria-label="item.label" @keydown="onGroupKeydown($event, item.id)">
                <component
                  :is="child.disabled ? 'span' : topLink(child).is"
                  v-bind="child.disabled ? { 'aria-disabled': 'true' } : topLink(child).props"
                  v-for="child in item.children"
                  :key="child.id"
                  class="flex h-8 items-center gap-2 rounded-inner px-2 text-sm outline-none transition-colors duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-ring"
                  :class="child.disabled ? 'cursor-not-allowed text-muted opacity-55' : activeTest(child) ? 'bg-brand-soft text-brand' : 'text-ink hover:bg-ink/[0.05]'"
                  :aria-current="activeTest(child) ? 'page' : undefined"
                  @click="!child.disabled && (onBottom(child), leaveGroup(item.id))"
                >
                  <LpIcon v-if="child.icon" :name="child.icon" :size="14" class="text-muted" />
                  {{ child.label }}
                </component>
              </nav>
            </LpPopover>
            <component
              :is="item.disabled ? 'button' : topLink(item).is"
              v-else
              v-bind="item.disabled ? { type: 'button', disabled: true } : topLink(item).props"
              class="relative inline-flex h-8 items-center gap-1.5 rounded-control px-2.5 text-sm font-medium outline-none lp-state focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55"
              :class="activeTest(item) ? 'bg-brand-soft text-brand' : 'text-muted hover:bg-ink/[0.05] hover:text-ink'"
              :aria-current="activeTest(item) ? 'page' : undefined"
              @click="!item.disabled && onBottom(item)"
            >
              <LpIcon v-if="item.icon" :name="item.icon" :size="15" />
              {{ item.label }}
            </component>
          </template>
        </nav>

        <!-- The title block eases its height: a page that adds a subtitle, or a
             translation that wraps a long title onto a second line, otherwise
             re-lays the whole bar in one frame. Width is left free so the
             truncation still resolves against the space actually available. -->
        <LpShift axis="height" presence class="flex min-w-0 flex-1 items-center" :style="crumbFloor ? { minWidth: `${crumbFloor}px` } : undefined">
          <slot name="header-title">
            <template v-if="breadcrumbs?.length">
              <h1 class="sr-only">{{ breadcrumbs[breadcrumbs.length - 1]!.label }}</h1>
              <LpBreadcrumbs :items="breadcrumbs" class="min-w-0" data-part="breadcrumbs" />
            </template>
            <h1 v-else-if="layout !== 'topbar'" :class="ui.title" data-part="title">{{ pageTitle }}</h1>
          </slot>
        </LpShift>

        <!-- Actions ease their WIDTH. This is the bar's worst offender: page
             actions arrive by teleport, so a button appears or disappears with
             the route or the section tab, and a translation swaps a short label
             for a long one — each snapping every control to its left sideways.
             Kept mounted regardless of the slot, so a page that only teleports
             into it still gets the easing (an empty box measures zero wide and
             costs nothing).

             `max-w` + horizontal scroll rather than `shrink-0`: a phone cannot
             fit a title and three buttons on one line, and an unshrinkable box
             resolved that by pushing its own contents past the right edge —
             where there is nothing to scroll to and nothing to press. The
             actions now cap at two thirds of the bar and scroll within it,
             so the title keeps a third and every button stays reachable; a
             trail below md holds room for itself whole, up to 60% of the bar. -->
        <div class="group/strip -my-1.5 -mr-1.5 ml-auto flex min-w-0 max-w-[66%] shrink md:my-0 md:mr-0 md:max-w-none md:shrink-0">
          <ScrollStripButtons v-if="actionsScroll" :strip="actionStrip" buttons="auto" :button-class="STRIP_BUTTON_BESIDE" :side="-1" />
          <LpShift
            ref="headerActions"
            axis="width"
            anchor="end"
            presence
            :class="ui.actions"
            data-part="actions"
            :data-lp-more-start="actionsScroll && actionStrip.overflowing.value && !actionStrip.atStart.value ? '' : undefined"
            :data-lp-more-end="actionsScroll && actionStrip.overflowing.value && !actionStrip.atEnd.value ? '' : undefined"
          >
            <slot name="header-actions" />
          </LpShift>
          <ScrollStripButtons v-if="actionsScroll" :strip="actionStrip" buttons="auto" :button-class="STRIP_BUTTON_BESIDE" :side="1" />
        </div>
        </slot>
        <!-- Centred against the whole bar, not between the title and the
             actions: there it would drift sideways as buttons came and went. -->
        <div v-if="$slots['header-center']" class="pointer-events-none absolute inset-y-0 left-1/2 flex -translate-x-1/2 items-center">
          <div class="pointer-events-auto"><slot name="header-center" /></div>
        </div>
      </header>

      <!-- full-bleed: page owns the whole region (canvas/map); otherwise the
           single scroll region with padding. The page is rendered once and
           moved between the two by a teleport rather than drawn in two
           branches: switching branches remounted the whole page, so a section
           tab going from a full-bleed page to a padded one cut instead of
           playing its transition, and lost the page's state. Until mount the
           page stays in the scroll region, which is what a server render has. -->
      <template v-if="contextVisible">
        <slot name="context-nav" :items="contextItems" :mode="navMode">
          <AppShellContextNav
            :class="[windowScrolls && `${STICKY} top-(--lp-shell-header) transition-[top] duration-[var(--duration-medium)] ease-[var(--ease-settle)]`]"
            style="grid-area: context"
            :items="contextItems"
            :is-active="activeTest"
            :label="text.contextNav"
            @select="onBottom"
          />
        </slot>
      </template>
      <main ref="mainEl" :id="mainId" tabindex="-1" :data-lp-density="density" :class="['flex min-h-0 min-w-0 flex-col outline-none', backToTop && 'relative', inset?.main, mainSafe]" style="grid-area: main">
        <!-- LpBanner's place: across the whole content region under the header,
             outside the page's scroll, so it stays in view and the page
             slides down under it as it folds open. -->
        <div v-if="$slots.banner" ref="bannerEl" :class="ui.banner" data-part="banner"><slot name="banner" /></div>
        <div ref="bleedEl" v-show="bleeding" :id="bleedId" class="min-h-0 flex-1 overflow-hidden" />
        <div v-if="documentScroll" v-show="!bleeding" ref="pageEl" :class="['flex-1', ui.page]" data-part="page">
          <Teleport :to="`#${bleedId}`" :disabled="!bleeding" defer>
            <slot />
          </Teleport>
        </div>
        <LpScrollArea
          v-else
          v-show="!bleeding"
          ref="scrollArea"
          class="min-h-0 flex-1"
          :content-class="ui.page"
          :ui="{ viewport: 'overscroll-y-contain' }"
          data-part="page"
          @scroll="onMainScroll"
        >
          <Teleport :to="`#${bleedId}`" :disabled="!bleeding" defer>
            <slot />
          </Teleport>
        </LpScrollArea>
        <Transition v-bind="BACK_TO_TOP">
          <LpButton
            v-if="backToTop && scrolledFar && !bleeding"
            :class="backToTopClass"
            :style="backToTopLift"
            variant="outline"
            size="sm"
            square
            :aria-label="text.backToTop"
            @click="scrollToTop"
          >
            <LpIcon name="lucide:arrow-up" :size="16" />
          </LpButton>
        </Transition>
      </main>
      <aside v-if="hasAside" v-show="!away" ref="asideEl" :inert="bare || undefined" :aria-label="text.aside" :class="ui.aside" style="grid-area: aside" data-part="aside">
        <LpScrollArea ref="asideArea" class="min-h-0 flex-1" content-class="p-4">
          <slot name="aside" />
        </LpScrollArea>
      </aside>
      <LpPageScrollbar v-if="windowScrolls && pageScrollbar" top="var(--lp-shell-top)" bottom="var(--lp-shell-bottom)" />
      <div
        v-if="$slots.player"
        v-show="!away"
        ref="playerEl"
        :inert="bare || undefined"
        :class="windowScrolls && STICKY"
        :style="{ gridArea: 'player', bottom: windowScrolls ? `${navRail ? 0 : bottomBarHeight}px` : undefined, '--lp-player-safe': bottomBarHeight && !navRail ? '0px' : undefined }"
        data-part="player"
      >
        <slot name="player" />
      </div>
      <LpBottomNav
        v-if="bottomNav"
        v-show="!away"
        ref="bottomBarEl"
        :inert="bare || undefined"
        :class="[burgerHidden[mobileBreakpoint], navRail ? [railSticky('sidebar', windowScrolls), 'z-(--z-sticky)'] : windowScrolls && `${STICKY} bottom-0`]"
        :style="{ gridArea: navRail ? 'sidebar' : 'bottom' }"
        :orientation="navRail ? 'vertical' : 'horizontal'"
        :edge="side"
        :items="bottomItems"
        :is-active="activeTest"
        :more="moreShown"
        :more-active="moreActive"
        :more-expanded="drawerOpen"
        @select="onBottom"
        @more="drawerOpen = true"
      />

    <slot name="overlays" />
    <LpPageMenu :policy="nativeMenu" :items="pageMenuItems" :link="pageLink" />
  </div>
</template>
