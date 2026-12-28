<script setup lang="ts">
/*
 * App-shell side navigation. A vertical rail of icon + label items, optionally
 * split into labelled sections, with the active item marked by a sliding brand
 * pill (motion-v shared layoutId — same feel as Tabs/Segmented/Pagination).
 * Items carry an optional badge count. Header/footer slots hold a logo, a
 * collapse control, a user chip, etc. Data-driven: bind the active id with
 * v-model. Each item can route via href (rendered as <a>) or just emit select.
 *
 * Phones: set `responsive` and the rail hides below the `mobileBreakpoint` and
 * is replaced by a swipeable LpDrawer (pulled in from the edge, swiped shut).
 * The host owns the burger button and binds v-model:open; selecting an item
 * auto-closes the drawer. With `responsive` off the component renders exactly
 * the static <nav> it always has — existing call sites are unaffected.
 */
import { clamp } from "../composables/clamp"
import { computed, nextTick, onBeforeUnmount, provide, ref, useAttrs, useId } from "vue"
import { useUi, type UiOverrides } from "../composables/useUi"
import { mergeClass } from "../composables/useMergedClass"
import { parseCombo, useHotkeys } from "../composables/useHotkeys"
import { startPointerDrag } from "../composables/pointerDrag"
import { usePersisted } from "../composables/usePersisted"
import { useLabels, useLpConfig } from "../composables/useLpConfig"
import LpDrawer from "./LpDrawer.vue"
import LpIcon from "./LpIcon.vue"
import LpInput from "./LpInput.vue"
import LpTooltip from "./LpTooltip.vue"
import LpSidebarNav from "./LpSidebarNav.vue"
import SidebarScope from "./SidebarScope.vue"
import { SIDEBAR_SCOPE, type SidebarItem, type SidebarSection, type SidebarSize } from "./sidebar"
import type { PullFrom } from "./drawerPull"

export type { SidebarItem, SidebarSection, SidebarSectionAction, SidebarSize } from "./sidebar"

/** The sidebar's parts, for its `ui` prop, `lpConfig({ ui: { sidebar } })` and `[data-part]` CSS. */
export type SidebarPart = "rail" | "header" | "title" | "top" | "actions" | "footer" | "section" | "group" | "row" | "pill"

/** Wording of the sidebar's landmark and controls. */
export type SidebarLabels = {
  nav: string
  search: string
  pinned: string
  pin: string
  unpin: string
  /** A pinned page's menu: move it within the pinned pages. */
  pinUp: string
  pinDown: string
  /** The empty place a page is dropped on to pin it. */
  dropToPin: string
  expand: string
  compact: string
  expandRail: string
  resize: string
}

const props = withDefaults(
  defineProps<{
    /** Active item id (v-model). Ignored when `isActive` is provided. */
    modelValue?: string
    /** Flat items, or sections for grouped nav. */
    items?: SidebarItem[]
    sections?: SidebarSection[]
    /**
     * Custom active test — for router-driven nav where "active" is a path-prefix
     * match (e.g. /billing vs /billing-details), not a simple id compare. When
     * given it overrides the modelValue check. The consumer owns the routing.
     */
    isActive?: (item: SidebarItem) => boolean
    /**
     * Put a filter field above the nav. A hundred-item sidebar is not read, it
     * is searched: past a screenful, scanning costs more than typing, and every
     * app that has one had built the same LpInput into the #header slot.
     *
     * Filtering is on `label` (and any `keywords` on the item), case- and
     * accent-insensitive. Sections whose items all fail drop out rather than
     * leaving a run of empty headings, and a collapsed section opens while a
     * query is active — a hidden match is the same as no match.
     */
    searchable?: boolean
    /** Placeholder for that field (defaults to the `search` label). */
    searchPlaceholder?: string
    /** Text overrides: `nav` names the landmark, `search` the filter field. */
    labels?: Partial<SidebarLabels>
    /** The query, when the app wants to own it (v-model:search). */
    search?: string
    /** Show a skeleton placeholder instead of the items. */
    loading?: boolean
    /** Skeleton row count while loading. */
    skeletonRows?: number
    /** Render the user/header skeleton row too (paired with a #header avatar). */
    skeletonHeader?: boolean
    /**
     * Collapse to a swipeable drawer on phones. Off by default so existing
     * static-rail usage is unchanged.
     */
    responsive?: boolean
    /** Drawer open state on mobile (v-model:open). Only used when `responsive`. */
    open?: boolean
    /** Tailwind breakpoint below which the drawer takes over. */
    mobileBreakpoint?: "sm" | "md" | "lg" | "xl"
    /** Let a pull from the left screen edge drag the mobile drawer open. */
    edgeOpen?: boolean
    /** Where that pull may start: the edge, anywhere on the page (Android), or `"off"` for none; see LpDrawer's `pullFrom`. */
    pullFrom?: PullFrom
    /**
     * Draw a hairline rule between the #header (logo) and the nav. On by
     * default — it visually anchors the brand above the items. Pass false for a
     * flush, header-less look.
     */
    divider?: boolean
    /**
     * Where this nav lives.
     *
     * `rail` is the app shell's edge: one hairline on the inner side, square
     * corners, the raised shell background.
     *
     * `panel` is a nav that sits inside a page next to the content it drives —
     * a settings index, a table picker. It is a card: boxed on all four sides
     * and rounded. Without it the rail's single border reads as a stray line
     * down the middle of the page, and a consumer cannot cancel it with a class
     * of their own.
     */
    variant?: "rail" | "panel"
    /** The side of the page it stands on: its border, its resize edge and its phone drawer follow. */
    side?: "left" | "right"
    /** Classes for the sidebar's parts: rail, header, title (the app's name standing in for a logo), top, actions, footer, and the nav's section (a group's heading), row and pill (the active marker). */
    ui?: UiOverrides<SidebarPart>
    /**
     * Rail width. A plain `class` cannot set it — the component's own `w-60`
     * wins, and the kit does not merge conflicting Tailwind classes — so the
     * width is a prop. Any CSS length; a page-embedded nav usually wants to
     * match the column it lives in.
     */
    width?: string
    /**
     * Which collapsible groups are folded away (v-model:collapsed). Leave it
     * unbound to let the sidebar fold long navs on its own — see
     * `autoCollapseAfter`.
     */
    collapsed?: string[]
    /**
     * Remember which groups the user folded, across visits, under this key
     * (the kit's storage, see `usePersisted`). Without it, and without
     * v-model:collapsed, the choice lasts for the session.
     */
    persist?: string
    /**
     * Fold collapsible groups automatically once the nav has more than this
     * many rows, counting headings, items and the pages under them alike.
     *
     * The reason is the reader, not the pixels: a short nav is taken in at a
     * glance, a long one has to be searched, and searching a list you did not
     * choose to have is the part that grates. Past the threshold the groups
     * that are not today's work fold themselves, and the one holding the
     * current page always stays open.
     *
     * 0 turns it off — the app then owns the state through `collapsed`.
     */
    autoCollapseAfter?: number
    /**
     * The active pill follows the hovered item, as in LpTabs. Off by default;
     * see LpSidebarNav for why a tall nav keeps it pinned.
     */
    hoverFollow?: boolean
    /**
     * Icons only (v-model:compact): each row's name, count and the pages under
     * it move into a card beside the icon. With `resizable` the person decides,
     * and the choice is remembered under `persist`.
     */
    compact?: boolean
    /**
     * With `compact`: each row is a tile, its icon over a short label, in an
     * 84px rail (the labelled rail), instead of a bare icon with its name in a
     * card. For a nav of ten to twenty sections where icons alone make people
     * hover to find their way. Labels truncate; keep them to a word.
     */
    compactLabels?: boolean
    /**
     * The person sizes the rail: drag its edge (double-click resets), drag it
     * narrow enough and it folds to icons, and a button and Ctrl+B fold it
     * outright. One mechanism, not two: a narrow rail that only truncates its
     * labels is the worst of both, so below a point it becomes the icon rail.
     */
    resizable?: boolean
    /** Rail width bounds while resizing, in px. */
    minWidth?: number
    maxWidth?: number
    /** The key that folds the rail when `resizable`. False turns it off. */
    compactHotkey?: string | false
    /**
     * Rows offer "Pin to top" in their menu, and pinned pages lead the nav
     * (v-model:pinned, ids; remembered under `persist` when unbound).
     */
    pinnable?: boolean
    pinned?: string[]
    /** How long the pointer rests on a row with a `preview` before its card opens, in ms. */
    previewDelay?: number
    /**
     * Mark the app as not production: a coloured band along the top of the rail
     * with the label hanging from it ("staging", "local"). It is there so an
     * edit on the test copy is not mistaken for one on the real thing; leave it
     * unset in production.
     */
    environment?: string | { label: string; tone?: "warning" | "danger" | "action" | "brand" }
    /**
     * The app's hint system (createHintSystem). Rows that name a `hintPage`
     * then mark unread news on it with a dot, with nothing for the app to wire.
     */
    hints?: { unreadNews: (page?: string) => readonly unknown[] }
    /**
     * The app's name in the header when there is no #header: unset, the name
     * from `lpConfig({ app })` (with its icon); an empty string shows nothing,
     * as before.
     */
    title?: string
    /** Row size: `lg` for a short nav that should fill the rail, `sm` for a long one. See `SidebarSize`. */
    size?: SidebarSize
  }>(),
  {
    skeletonRows: 6,
    skeletonHeader: false,
    responsive: false,
    mobileBreakpoint: "md",
    divider: true,
    variant: "rail",
    autoCollapseAfter: 14,
    hoverFollow: false,
    compact: undefined,
    minWidth: 180,
    maxWidth: 420,
    compactHotkey: "Ctrl+B",
    previewDelay: 900,
    size: "md",
  },
)

const emit = defineEmits<{
  (e: "update:modelValue", id: string): void
  (e: "update:open", value: boolean): void
  (e: "update:collapsed", keys: string[]): void
  (e: "select", item: SidebarItem): void
  (e: "update:search", value: string): void
  (e: "update:compact", value: boolean): void
  (e: "update:pinned", ids: string[]): void
}>()

defineSlots<{
  /** The brand; `compact` says the rail is down to icons. */
  header?: (props: { compact?: boolean }) => unknown
  /**
   * Between the header and the nav, outside its scroll: a status, a plan or
   * the current object (LpSidebarCard). Kept out of #header, whose height
   * lines up with the app's header bar.
   */
  top?: (props: { compact?: boolean }) => unknown
  actions?: (props: { compact?: boolean }) => unknown
  footer?: (props: { compact?: boolean }) => unknown
  item?: (props: { item: SidebarItem; active: boolean }) => unknown
  /** A group's heading, in place of its title (the fold control around it stays the nav's). */
  section?: (props: { section: SidebarSection; open: boolean }) => unknown
}>()

const text = useLabels<SidebarLabels>(
  "sidebar",
  {
    nav: "Sidebar",
    search: "Search",
    pinned: "Pinned",
    pin: "Pin to top",
    unpin: "Unpin",
    pinUp: "Move up",
    pinDown: "Move down",
    dropToPin: "Drop here to pin",
    expand: "Show the pages under it",
    compact: "Collapse the sidebar",
    expandRail: "Expand the sidebar",
    resize: "Drag to resize, double-click to reset",
  },
  () => props.labels,
)
const placeholder = computed(() => props.searchPlaceholder ?? text.value.search)

const config = useLpConfig()
/* What stands in for a logo: the `title`, else the app's name and icon from the config. */
const brand = computed(() => {
  if (props.title !== undefined) return props.title ? { name: props.title, icon: undefined } : null
  const app = config.value.app
  return app?.name ? { name: app.name, icon: app.icon } : null
})
const brandInitial = computed(() => [...(brand.value?.name ?? "")][0] ?? "")

function withNews(item: SidebarItem): SidebarItem {
  const children = item.children?.map(withNews)
  const pages = item.hintPage === undefined ? [] : Array.isArray(item.hintPage) ? item.hintPage : [item.hintPage]
  const fresh = !!props.hints && pages.some((p) => props.hints!.unreadNews(p).length > 0)
  return fresh || children ? { ...item, children, dot: item.dot || fresh } : item
}

// Normalise both inputs to a single section list.
const allGroups = computed<SidebarSection[]>(() => {
  const groups = props.sections ?? (props.items ? [{ items: props.items }] : [])
  return props.hints ? groups.map((g) => ({ ...g, items: g.items.map(withNews) })) : groups
})

/*
 * The filter query. Controlled through v-model:search when the app wants it —
 * a nav whose query is part of the URL, say — and kept here otherwise, so
 * `searchable` alone is enough to get a working field.
 */
const ownSearch = ref("")
const query = computed({
  get: () => props.search ?? ownSearch.value,
  set: (v) => {
    ownSearch.value = v
    emit("update:search", v)
  },
})

/** Case- and accent-insensitive, so "reglas" finds "Reglas" and "Règles". */
function normalise(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
}

function matches(item: SidebarItem, needle: string): boolean {
  if (normalise(item.label).includes(needle)) return true
  return (item.keywords ?? []).some((k) => normalise(k).includes(needle))
}

/** The item if it matches, with every page under it; else only the pages under it that match. */
function narrowed(item: SidebarItem, needle: string): SidebarItem | null {
  if (matches(item, needle)) return item
  const children = (item.children ?? []).filter((c) => matches(c, needle))
  return children.length ? { ...item, children } : null
}

const groups = computed<SidebarSection[]>(() => {
  const needle = normalise(query.value.trim())
  if (!needle) return allGroups.value
  // A section with no surviving items is dropped whole: a heading with nothing
  // under it reads as a section that failed to load rather than one that
  // matched nothing.
  return allGroups.value
    .map((section) => ({
      ...section,
      items: section.items.map((i) => narrowed(i, needle)).filter((i): i is SidebarItem => i !== null),
    }))
    .filter((section) => section.items.length > 0)
})

/** True while a query is narrowing the list — used to force groups open. */
const filtering = computed(() => query.value.trim().length > 0)

function itemActive(item: SidebarItem): boolean {
  return props.isActive ? props.isActive(item) : item.id === props.modelValue
}

function keyOf(section: SidebarSection): string {
  return section.key ?? section.title ?? ""
}

/*
 * Folded state. The app may own it (v-model:collapsed); otherwise the sidebar
 * keeps it, for the session or, under `persist`, across visits. Null until
 * something is toggled, so the automatic folding below still applies.
 */
const ownCollapsed = usePersisted<string[] | null>(
  () => props.persist && `lp-sidebar:${props.persist}`,
  null,
  { validate: (value): value is string[] | null => value === null || (Array.isArray(value) && value.every((k) => typeof k === "string")) },
)

/** Headings, items and their pages: what the eye actually has to walk past. */
const navLength = computed(() =>
  groups.value.reduce(
    (n, g) => n + (g.title ? 1 : 0) + g.items.reduce((rows, i) => rows + 1 + (i.children?.length ?? 0), 0),
    0,
  ),
)

/*
 * Nothing chosen yet and the nav is long: fold the collapsible groups, except
 * the one the reader is standing in. Once anything is toggled the choice is a
 * decision and this stops second-guessing it.
 */
const autoCollapsed = computed<string[]>(() => {
  const limit = props.autoCollapseAfter
  if (!limit || navLength.value <= limit) return []
  return groups.value
    .filter((g) => g.collapsible && !g.items.some((i) => itemActive(i) || !!i.children?.some(itemActive)))
    .map(keyOf)
    .filter(Boolean)
})

const collapsedKeys = computed<string[]>(() =>
  // Nothing stays folded while a query is on: a section that matched but is
  // closed looks exactly like a section that did not match, and the person is
  // typing precisely because they cannot find the thing by eye.
  filtering.value ? [] : (props.collapsed ?? ownCollapsed.value ?? autoCollapsed.value),
)

function toggleSection(key: string, collapsed: boolean) {
  const next = collapsed
    ? [...new Set([...collapsedKeys.value, key])]
    : collapsedKeys.value.filter((k) => k !== key)
  // A bound value is the app's: storing it too would surface a stale choice
  // the day the binding goes. The same goes for compact and pins below.
  if (props.collapsed === undefined) ownCollapsed.value = next
  emit("update:collapsed", next)
}

/*
 * Compact and width. Bound, the app owns them; unbound, the sidebar keeps them,
 * across visits under `persist`.
 */
const ownCompact = usePersisted<boolean>(() => props.persist && `lp-sidebar:${props.persist}:compact`, false)
const isCompact = computed(() => props.compact ?? ownCompact.value)
function setCompact(value: boolean) {
  if (props.compact === undefined) ownCompact.value = value
  emit("update:compact", value)
}
provide(SIDEBAR_SCOPE, { compact: isCompact, labelled: computed(() => isCompact.value && !!props.compactLabels) })

const ENV_TONE = {
  warning: "bg-accent text-ink-inverse",
  danger: "bg-danger text-white",
  action: "bg-action text-ink-inverse",
  brand: "bg-brand text-ink-inverse",
} as const
const env = computed(() => {
  const e = props.environment
  if (!e) return null
  const { label, tone = "warning" } = typeof e === "string" ? { label: e } : e
  return { label, tone: ENV_TONE[tone] }
})

const DEFAULT_WIDTH = 240
const COMPACT_WIDTH = 64
const LABELLED_WIDTH = 84
const ownWidth = usePersisted<number>(() => props.resizable && props.persist && `lp-sidebar:${props.persist}:width`, DEFAULT_WIDTH, {
  validate: (value): value is number => typeof value === "number" && Number.isFinite(value),
})
const dragging = ref(false)

/*
 * The bounds apply to what is drawn, not to what is kept: a width remembered
 * under other bounds fits today's, and comes back if they widen again.
 */
const boundedWidth = (width: number) => clamp(width, props.minWidth, props.maxWidth)

const railWidth = computed(() => {
  if (isCompact.value) return `${props.compactLabels ? LABELLED_WIDTH : COMPACT_WIDTH}px`
  if (props.resizable) return `${boundedWidth(ownWidth.value)}px`
  return props.width
})

/*
 * Dragging past the narrowest width folds the rail to icons, and dragging a
 * folded rail out unfolds it: below a point labels only truncate to nothing
 * useful, and the icon rail is the honest form of "narrow".
 */
const FOLD_AT = 132
let stopResize: (() => void) | null = null
onBeforeUnmount(() => stopResize?.())

function startResize(event: PointerEvent) {
  if (event.button !== 0) return
  const from = event.clientX
  const start = isCompact.value ? COMPACT_WIDTH : boundedWidth(ownWidth.value)
  dragging.value = true
  stopResize = startPointerDrag(event, {
    move(e) {
      // A rail on the right grows as the pointer moves left.
      const wanted = start + (props.side === "right" ? from - e.clientX : e.clientX - from)
      if (wanted < FOLD_AT) {
        // Folded by dragging: the width it unfolds to is the one it had, not
        // the narrowest the drag passed through on its way down.
        if (!isCompact.value) setCompact(true)
        if (start !== COMPACT_WIDTH) ownWidth.value = start
        return
      }
      if (isCompact.value) setCompact(false)
      ownWidth.value = Math.round(boundedWidth(wanted))
    },
    end() {
      dragging.value = false
      stopResize = null
    },
  })
}
const railEl = ref<HTMLElement | null>(null)
async function searchFromCompact() {
  setCompact(false)
  await nextTick()
  railEl.value?.querySelector<HTMLInputElement>("input")?.focus()
}

function resetWidth() {
  ownWidth.value = DEFAULT_WIDTH
  setCompact(false)
}

useHotkeys(() =>
  props.resizable && props.compactHotkey
    ? [
        {
          ...parseCombo(props.compactHotkey),
          help: { group: text.value.nav, label: text.value.compact, combo: props.compactHotkey },
          handler: () => setCompact(!isCompact.value),
        },
      ]
    : [],
)

/* Pinned pages, by id; unbound they are kept under `persist`. */
const ownPinned = usePersisted<string[]>(() => props.persist && `lp-sidebar:${props.persist}:pinned`, [], {
  validate: (value): value is string[] => Array.isArray(value) && value.every((k) => typeof k === "string"),
})
const pinnedIds = computed(() => props.pinned ?? ownPinned.value)
const everyItem = computed(() => allGroups.value.flatMap((g) => g.items.flatMap((i) => [i, ...(i.children ?? [])])))
const pinnedItems = computed<SidebarItem[]>(() =>
  props.pinnable
    ? pinnedIds.value.map((id) => everyItem.value.find((i) => i.id === id)).filter((i): i is SidebarItem => !!i)
    : [],
)
function togglePin(id: string) {
  const next = pinnedIds.value.includes(id) ? pinnedIds.value.filter((k) => k !== id) : [...pinnedIds.value, id]
  if (props.pinned === undefined) ownPinned.value = next
  emit("update:pinned", next)
}
/* A page dropped among the pinned ones, or moved there from its menu: pinned in front of `before`, at the end without one. */
function movePin(id: string, before: string | null) {
  const rest = pinnedIds.value.filter((k) => k !== id)
  const at = before === null ? -1 : rest.indexOf(before)
  const next = at < 0 ? [...rest, id] : [...rest.slice(0, at), id, ...rest.slice(at)]
  if (props.pinned === undefined) ownPinned.value = next
  emit("update:pinned", next)
}

function activate(item: SidebarItem) {
  if (item.disabled) return
  emit("update:modelValue", item.id)
  emit("select", item)
  // Selecting an item dismisses the mobile drawer; harmless on desktop.
  if (props.responsive && props.open) emit("update:open", false)
}

// Each shell (rail vs drawer) gets its own pill layoutId: when responsive they
// can be mounted at once, and a shared layoutId would make motion-v tug one pill
// between two live elements.
const baseId = `lp-sidebar-${useId()}`
const railPillId = `${baseId}-rail`
const drawerPillId = `${baseId}-drawer`

// Hide the static rail at/under the breakpoint when responsive; otherwise the
// rail is always shown and the drawer is never rendered.
const RAIL_VISIBILITY: Record<NonNullable<typeof props.mobileBreakpoint>, string> = {
  sm: "hidden sm:flex",
  md: "hidden md:flex",
  lg: "hidden lg:flex",
  xl: "hidden xl:flex",
}
const railClass = computed(() =>
  props.responsive ? RAIL_VISIBILITY[props.mobileBreakpoint] : "flex",
)

// Chrome is per variant, not per consumer: a `class` cannot cancel a border the
// component already put on (the kit does not merge conflicting Tailwind classes),
// so the two looks are spelled out here instead.
const chromeClass = computed(() =>
  props.variant === "panel"
    ? "rounded-card border border-line bg-surface-raised"
    : `${props.side === "right" ? "border-l" : "border-r"} border-line bg-surface-raised`,
)

/* As tall as the shell's header beside it (`--lp-header-height`, LpAppShell's `headerHeight`). */
const HEADER_ROW = "-mt-3 h-(--lp-header-height,4rem) transition-[height] duration-(--duration-medium) ease-(--ease-settle) motion-reduce:transition-none"

const ui = useUi<SidebarPart>(
  "sidebar",
  () => ({
    rail: mergeClass(
      "relative h-full shrink-0 flex-col gap-1",
      railClass.value,
      chromeClass.value,
      isCompact.value ? "px-2 py-3" : "p-3",
      railWidth.value ? "" : "w-60",
      dragging.value ? "" : "transition-[width] duration-(--duration-medium) ease-[var(--ease-emphasized)] motion-reduce:transition-none",
    ),
    header: mergeClass(
      "mb-3 flex shrink-0 items-center",
      props.variant === "panel" ? "pb-3" : isCompact.value ? `${HEADER_ROW} -mx-2 overflow-hidden` : `${HEADER_ROW} -mx-3 px-3`,
      props.divider ? "border-b border-line" : "",
    ),
    title: "flex min-w-0 items-center gap-2.5 text-base font-semibold text-ink",
    top: "mb-2 flex shrink-0 flex-col gap-2",
    actions: "mt-2 flex shrink-0 flex-col gap-2",
    footer: "mt-2 shrink-0 overflow-hidden border-t border-line pt-3",
    // The nav's own (LpSidebarNav reads them from this same `ui`); empty here so they merge over the nav's.
    section: "",
    group: "",
    row: "",
    pill: "",
  }),
  () => props.ui,
)
/* The consumer's class merges over the rail's own (it was appended, so stylesheet order picked the winner). */
const sidebarAttrs = useAttrs()
const railAttrs = computed(() => {
  const { class: _class, ...rest } = sidebarAttrs
  return rest
})
const railMerged = computed(() => mergeClass(ui.value.rail, sidebarAttrs.class as string | undefined))

// This component has a fragment root (the desktop <nav> + the mobile drawer), so
// Vue can't auto-inherit a consumer-passed `class`. Take attrs over manually and
// land them on the desktop rail (where a layout class like `shrink-0` belongs).
defineOptions({ inheritAttrs: false })

// The rail and the drawer draw the same list and the same search over it.
const navBinds = computed(() => ({
  groups: groups.value,
  pinnable: props.pinnable,
  pinned: pinnedItems.value,
  previewDelay: props.previewDelay,
  labels: text.value,
  itemActive,
  loading: props.loading,
  skeletonRows: props.skeletonRows,
  skeletonHeader: props.skeletonHeader,
  collapsedKeys: collapsedKeys.value,
  hoverFollow: props.hoverFollow,
  size: props.size,
  ui: props.ui,
  onActivate: activate,
  onToggleSection: toggleSection,
  onTogglePin: togglePin,
  onMovePin: movePin,
}))
const searchField = computed(() => ({
  size: "sm" as const,
  icon: "lucide:search",
  clearable: true,
  enterkeyhint: "search",
  class: "mb-2 shrink-0",
  placeholder: placeholder.value,
  "aria-label": placeholder.value,
}))
</script>

<template>
  <!-- Desktop / always-on rail -->
  <nav
    ref="railEl"
    v-bind="railAttrs"
    :class="railMerged"
    :style="railWidth ? { width: railWidth } : undefined"
    :data-compact="isCompact || undefined"
    :data-side="side ?? 'left'"
    data-lp-sidebar
    data-part="rail"
    :aria-label="text.nav"
  >
    <div v-if="env" class="pointer-events-none absolute inset-x-0 top-0 z-20 h-[3px]" :class="env.tone" />
    <span
      v-if="env && !isCompact"
      class="pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 rounded-b-small px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wide"
      :class="env.tone"
    >
      {{ env.label }}
    </span>
    <!-- Rail: edge-to-edge (negative margins cancel the p-3) and the shell's header height to match
         the app header, so its bottom hairline continues the header's border-b.
         Panel: kept inside the padding — bleeding to the edge would cut across
         the rounded corners. -->
    <div v-if="$slots.header" :class="ui.header" data-part="header">
      <div v-if="isCompact" class="flex shrink-0 justify-center" :class="compactLabels ? 'w-full' : 'w-16'">
        <slot name="header" :compact="true" />
      </div>
      <slot v-else name="header" :compact="false" />
    </div>
    <!-- No logo: the app's name, its tile staying where the compact rail
         centres it while the name fades with the width. -->
    <div v-else-if="brand" :class="ui.header" data-part="header">
      <div
        :class="[ui.title, 'transition-[padding] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none', isCompact ? (compactLabels ? 'pl-[1.625rem]' : 'pl-4') : '']"
        data-part="title"
      >
        <span class="grid size-8 shrink-0 place-items-center rounded-control bg-brand text-sm text-ink-inverse" aria-hidden="true">
          <LpIcon v-if="brand.icon" :name="brand.icon" :size="17" />
          <template v-else>{{ brandInitial }}</template>
        </span>
        <span
          class="truncate transition-opacity duration-(--duration-fast) motion-reduce:transition-none"
          :class="isCompact ? 'opacity-0' : ''"
        >{{ brand.name }}</span>
      </div>
    </div>

    <div v-if="$slots.top" :class="[ui.top, isCompact ? 'items-center' : '']" data-part="top">
      <slot name="top" :compact="isCompact" />
    </div>

    <!-- The filter sits between the brand and the nav: it belongs to the list,
         not to the header, and a person reaching for it is already looking at
         the items. -->
    <!-- Folded, the filter is a button: a field forty pixels wide holds no
         query, so the rail opens to give it room and puts the caret in it. -->
    <LpTooltip v-if="searchable && isCompact" :content="placeholder" side="right">
      <button
        type="button"
        class="mb-2 ml-1 grid size-10 shrink-0 place-items-center rounded-control text-muted outline-none transition-colors hover:bg-ink/[0.05] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
        :aria-label="placeholder"
        @click="searchFromCompact"
      >
        <LpIcon name="lucide:search" :size="17" />
      </button>
    </LpTooltip>
    <LpInput
      v-if="searchable && !isCompact"
      v-model="query"
      v-bind="searchField"
    />
    <LpSidebarNav
      v-bind="navBinds"
      :pill-id="railPillId"
      :compact="isCompact"
      :labelled="isCompact && compactLabels"
    >
      <template v-if="$slots.item" #item="slotProps">
        <slot name="item" v-bind="slotProps" />
      </template>
      <template v-if="$slots.section" #section="slotProps">
        <slot name="section" v-bind="slotProps" />
      </template>
    </LpSidebarNav>

    <LpTooltip v-if="resizable" :content="isCompact ? text.expandRail : text.compact" side="right">
      <button
        type="button"
        class="mt-1 flex h-8 shrink-0 items-center gap-2 rounded-control px-3 text-xs text-muted outline-none transition-colors hover:bg-ink/[0.05] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
        :class="isCompact ? 'ml-1 w-10 justify-center px-0' : ''"
        :aria-label="isCompact ? text.expandRail : text.compact"
        :aria-pressed="isCompact"
        @click="setCompact(!isCompact)"
      >
        <LpIcon :name="isCompact ? 'lucide:panel-left-open' : 'lucide:panel-left-close'" :size="16" class="shrink-0" />
        <span v-if="!isCompact" class="truncate">{{ text.compact }}</span>
      </button>
    </LpTooltip>

    <!-- Actions (search, "new …") sit just above the footer, pinned to the
         bottom of the rail and outside the scroll region — not trailing the
         nav list. -->
    <div v-if="$slots.actions" :class="[ui.actions, isCompact ? (compactLabels ? 'w-full items-center' : 'w-12 items-center') : '']" data-part="actions">
      <slot name="actions" :compact="isCompact" />
    </div>

    <!-- One render for both widths: content that eases between them (an
         LpSidebarAccount) is not remounted when the rail folds. -->
    <div v-if="$slots.footer" :class="ui.footer" data-part="footer">
      <div :class="isCompact ? ['flex flex-col items-center gap-1', compactLabels ? 'w-full' : 'w-12'] : ''">
        <slot name="footer" :compact="isCompact" />
      </div>
    </div>

    <!-- The edge itself is the handle: a few pixels either side of the
         hairline, a brand line while it is held. -->
    <div
      v-if="resizable && variant === 'rail'"
      role="separator"
      aria-orientation="vertical"
      :aria-label="text.resize"
      :title="text.resize"
      class="group/resize absolute inset-y-0 z-10 w-3 cursor-col-resize touch-none"
      :class="side === 'right' ? '-left-1.5' : '-right-1.5'"
      @pointerdown="startResize"
      @dblclick="resetWidth"
    >
      <span
        class="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-brand opacity-0 transition-opacity duration-(--duration-fast) group-hover/resize:opacity-60"
        :class="dragging ? '!opacity-100' : ''"
      />
    </div>
  </nav>

  <!-- Mobile: same nav inside a swipeable drawer (LpDrawer's edge pull and swipe to close). -->
  <LpDrawer
    v-if="responsive"
    :open="open"
    :direction="side === 'right' ? 'right' : 'left'"
    size="sm"
    :edge-open="edgeOpen"
    :pull-from="pullFrom"
    :edge-breakpoint="mobileBreakpoint"
    :aria-label="text.nav"
    @update:open="(v) => emit('update:open', v)"
  >
    <SidebarScope :compact="false">
    <nav class="flex h-full flex-col gap-1" :aria-label="text.nav">
      <div
        v-if="$slots.header"
        class="shrink-0"
        :class="divider ? 'mb-3 border-b border-line pb-3' : 'mb-2'"
      >
        <slot name="header" />
      </div>
      <div
        v-else-if="brand"
        class="shrink-0"
        :class="divider ? 'mb-3 border-b border-line pb-3' : 'mb-2'"
      >
        <div :class="ui.title">
          <span class="grid size-8 shrink-0 place-items-center rounded-control bg-brand text-sm text-ink-inverse" aria-hidden="true">
            <LpIcon v-if="brand.icon" :name="brand.icon" :size="17" />
            <template v-else>{{ brandInitial }}</template>
          </span>
          <span class="truncate">{{ brand.name }}</span>
        </div>
      </div>

      <div v-if="$slots.top" :class="ui.top">
        <slot name="top" :compact="false" />
      </div>

      <!-- The filter sits between the brand and the nav: it belongs to the list,
           not to the header, and a person reaching for it is already looking at
           the items. -->
      <LpInput
        v-if="searchable"
        v-model="query"
        v-bind="searchField"
      />
      <LpSidebarNav
        v-bind="navBinds"
        :pill-id="drawerPillId"
      >
        <template v-if="$slots.item" #item="slotProps">
          <slot name="item" v-bind="slotProps" />
        </template>
        <template v-if="$slots.section" #section="slotProps">
          <slot name="section" v-bind="slotProps" />
        </template>
      </LpSidebarNav>

      <div v-if="$slots.actions" class="mt-2 flex shrink-0 flex-col gap-2">
        <slot name="actions" />
      </div>

      <div v-if="$slots.footer" class="mt-2 shrink-0 border-t border-line pt-3">
        <slot name="footer" />
      </div>
    </nav>
    </SidebarScope>
  </LpDrawer>
</template>
