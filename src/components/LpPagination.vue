<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The pager's parts, for its `ui` prop, `lpConfig({ ui: { pagination } })` and `[data-part]` CSS. */
export type PaginationPart = "root" | "arrow" | "page" | "current" | "gap" | "pill"
</script>

<script setup lang="ts">
import { nodeWindow } from "../composables/realm"
/*
 * Page navigator. Pairs with LpTable but stands alone.
 *
 * Fixed-width window: we always render the SAME number of slots in the SAME
 * positions — first, an inner run of (2*siblings+1) pages, last, and the two
 * ellipsis spots. As the page changes only the *labels* in those slots change;
 * no slot is added or removed, so the row never reflows and nothing jumps.
 * Because slots are keyed by position (not page number), Vue reuses each node
 * and just swaps its number — which lets the brand pill glide between slots via
 * motion-v's shared layoutId with zero list-animation conflicts.
 */
import { clamp } from "../composables/clamp"
import { Motion } from "motion-v"
import { computed, defineAsyncComponent, nextTick, ref, useId } from "vue"
import { usePillTransition } from "../composables/usePillTransition"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import { afterMenuCloses } from "../composables/menuRoot"
import LpIcon from "./LpIcon.vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus } from "./menuItems"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useLabels } from "../composables/useLpConfig"
import { useResizeObserver } from "../composables/useResizeObserver"

/** Wording of the pagination controls. */
export type PaginationLabels = {
  nav: string
  previous: string
  next: string
}

const props = withDefaults(
  defineProps<{
    /** Current page, 1-based (v-model:page). */
    page?: number
    /** Total item count — used with pageSize to derive the page count. */
    total?: number
    pageSize?: number
    /** Direct page count; wins over total/pageSize when given. */
    pageCount?: number
    /** Pages shown on each side of the current one in the inner run. */
    siblings?: number
    disabled?: boolean
    labels?: Partial<PaginationLabels>
    /** Classes for the parts: root, arrow, page, current (the page you are on), gap (the "…"), pill. */
    ui?: UiOverrides<PaginationPart>
    /**
     * Page sizes to offer in the right-click menu's "Page size" (v-model:pageSize
     * picks one). Without them the menu has no such entry.
     */
    pageSizes?: number[]
    /**
     * The right-click menu (also Shift+F10 / the menu key): First page, Last
     * page, Go to page… (a small field over the pager) and Page size with
     * `pageSizes`. False leaves the browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the pager's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { page: 1, pageSize: 10, siblings: 1, menu: true },
)

const text = useLabels<PaginationLabels>(
  "pagination",
  { nav: "Pagination", previous: "Previous page", next: "Next page" },
  () => props.labels,
)

const emit = defineEmits<{
  (e: "update:page", value: number): void
  (e: "change", value: number): void
  (e: "update:pageSize", value: number): void
}>()

/*
 * The right-click menu, loaded on the first right-click: the ends of the
 * range, a jump to any page, and the page size when the app offers sizes.
 */
const pagerMenu = useMenuHost(
  () => !props.disabled,
  (items) => {
    const l = items.labels.value
    const sizes = props.pageSizes ?? []
    return joinMenus(
      [
        { label: l.firstPage, icon: "lucide:chevron-left", disabled: current.value === 1, onSelect: () => go(1) },
        { label: l.lastPage, icon: "lucide:chevron-right", disabled: current.value === count.value, onSelect: () => go(count.value) },
        { label: l.goToPage, icon: "lucide:hash", disabled: count.value < 2, onSelect: () => openJump(l.pageNumber, l.go) },
      ],
      sizes.length
        ? [{ label: l.pageSize, icon: "lucide:rows-3", children: sizes.map((n) => ({ label: l.perPage.replace("{n}", String(n)), selected: n === props.pageSize, onSelect: () => emit("update:pageSize", n) })) }]
        : [],
      props.menuItems,
    )
  },
  { enabled: () => props.menu },
)

/* "Go to page…": a number field in a popover over the pager, loaded when first asked for. */
const PageJump = defineAsyncComponent(() => import("./PageJump.vue"))
const jump = ref<{ label: string; go: string } | null>(null)
const jumpOpen = ref(false)
function openJump(label: string, go: string) {
  jump.value = { label, go }
  // After the menu has let go of focus, so the field's own focus is the one that stays.
  afterMenuCloses(() => (jumpOpen.value = true), root.value)
}
function focusCurrent() {
  void nextTick(() => root.value?.querySelector<HTMLElement>("[aria-current='page']")?.focus({ preventScroll: true }))
}

const count = computed(() => {
  // Guarded so a zero page size or a total still loading never yields an
  // "Infinity" or "NaN" page.
  const n =
    props.pageCount != null
      ? props.pageCount
      : props.total != null && props.pageSize > 0
        ? Math.ceil(props.total / props.pageSize)
        : 1
  return Number.isFinite(n) ? Math.max(1, Math.floor(n)) : 1
})

const current = computed(() =>
  Number.isFinite(props.page) ? clamp(Math.floor(props.page), 1, count.value) : 1,
)

// A fixed run of page slots. Each slot is either a real page or a gap ("…").
// The number of slots is constant for a given `count`, so the row width is
// stable as the user pages through.
type Slot = { kind: "page"; page: number } | { kind: "gap" }

// The row gives up siblings, down to none, when the room it is given is too
// narrow for them: on a phone nine slots and two arrows ran past the screen.
// The room is the parent's width, not the row's own, so dropping siblings
// cannot make the row look wide enough to bring them back.
const root = ref<HTMLElement | null>(null)
const room = ref(Infinity)
const slotWidth = ref(32)
const gap = ref(6)
function measure() {
  const nav = root.value
  // The menu's hidden anchor and the page jump's overlay are not slots.
  const slotEls = nav ? [...nav.children].filter((el) => !el.matches("[data-lp-menu-anchor], [data-lp-page-jump]")) : []
  if (!nav || !slotEls.length) return
  gap.value = parseFloat(nodeWindow(nav).getComputedStyle(nav).columnGap) || 0
  const used = slotEls.reduce((sum, el) => sum + (el as HTMLElement).offsetWidth, 0)
  slotWidth.value = used / slotEls.length
}
useResizeObserver(
  () => root.value?.parentElement,
  (entry) => {
    measure()
    if (entry) room.value = entry.contentRect.width
  },
)

const siblings = computed(() => {
  for (let n = props.siblings; n > 0; n--) {
    const items = Math.min(n * 2 + 1 + 4, count.value) + 2
    if (items * slotWidth.value + (items - 1) * gap.value <= room.value) return n
  }
  return 0
})

const slots = computed<Slot[]>(() => {
  const c = count.value
  const cur = current.value
  const inner = siblings.value * 2 + 1 // pages shown around (and including) current
  // Total = first + leftGap + inner + rightGap + last. Constant for a given
  // count, so the row width never changes as you page through.
  const total = inner + 4

  // Few enough pages to list them all (still a fixed run = count).
  if (c <= total) {
    return Array.from({ length: c }, (_, i) => ({ kind: "page", page: i + 1 }))
  }

  // Inner window [lo..hi] of length `inner`, clamped into [3 .. c-2] so there's
  // always a slot for first(1)+page 2 on the left and page c-1+last(c) on right.
  let lo = cur - siblings.value
  let hi = cur + siblings.value
  if (lo < 3) {
    hi += 3 - lo
    lo = 3
  }
  if (hi > c - 2) {
    lo -= hi - (c - 2)
    hi = c - 2
  }

  const out: Slot[] = [{ kind: "page", page: 1 }]
  // Dedicated gap slots: a gap when the window doesn't already touch the edge,
  // otherwise the adjacent real page — so the slot COUNT stays fixed either way.
  out.push(lo > 3 ? { kind: "gap" } : { kind: "page", page: 2 })
  for (let p = lo; p <= hi; p++) out.push({ kind: "page", page: p })
  out.push(hi < c - 2 ? { kind: "gap" } : { kind: "page", page: c - 1 })
  out.push({ kind: "page", page: c })
  return out
})

function go(p: number) {
  if (props.disabled) return
  const next = clamp(p, 1, count.value)
  if (next === current.value) return
  emit("update:page", next)
  emit("change", next)
}

// Geometry + interaction. No text/bg colour here — the pill paints the active
// fill, the per-state text colour below sits on top.
const navBase =
  "relative flex size-(--size-control-sm) items-center justify-center rounded-control text-sm outline-none lp-press active:scale-95 motion-reduce:active:scale-100 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100"

const navArrow =
  "border border-line text-muted hover:border-line-strong hover:text-ink disabled:hover:border-line disabled:hover:text-muted"

// The sliding brand pill (shared layoutId) glides under the current page.
const pillId = `lp-page-indicator-${useId()}`
const pillTransition = usePillTransition()

// Pagination is a nav row with its own spacing, which a compact table footer has to tighten.
const ui = useUi<PaginationPart>(
  "pagination",
  () => ({
    root: "relative flex items-center gap-1.5",
    arrow: `${navBase} ${navArrow}`,
    page: `${navBase} min-w-(--size-control-sm) px-2 border border-line text-muted hover:border-line-strong hover:text-ink`,
    current: `${navBase} min-w-(--size-control-sm) px-2 text-ink-inverse`,
    gap: "flex size-(--size-control-sm) items-center justify-center text-sm text-muted select-none",
    pill: "absolute inset-0 z-0 rounded-control bg-brand",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <nav
    ref="root"
    :class="rootClass"
    v-bind="rest" :aria-label="text.nav"
    @contextmenu="pagerMenu.onContextMenu">
    <button
      type="button"
      :class="ui.arrow"
      data-part="arrow"
      :disabled="disabled || current === 1"
      :aria-label="text.previous"
      @click="go(current - 1)"
    >
      <LpIcon name="lucide:chevron-left" :size="16" />
    </button>

    <!-- Keyed by POSITION (slot-i), not page number, so Vue reuses each node and
         only swaps the label — the row never re-creates buttons, so nothing
         flickers and the pill can travel smoothly between slots. -->
    <template v-for="(slot, i) in slots" :key="`slot-${i}`">
      <span
        v-if="slot.kind === 'gap'"
        :class="ui.gap"
        data-part="gap"
        aria-hidden="true"
        ><slot name="gap">…</slot></span
      >
      <button
        v-else
        type="button"
        :class="slot.page === current ? ui.current : ui.page"
        :data-part="slot.page === current ? 'current' : 'page'"
        :disabled="disabled"
        :aria-current="slot.page === current ? 'page' : undefined"
        @click="go(slot.page)"
      >
        <Motion
          v-if="slot.page === current"
          :layout-id="pillId"
          :transition="pillTransition"
          :class="ui.pill"
          data-part="pill"
        />
        <span class="relative z-10"><slot name="page" :page="slot.page" :current="slot.page === current">{{ slot.page }}</slot></span>
      </button>
    </template>

    <button
      type="button"
      :class="ui.arrow"
      data-part="arrow"
      :disabled="disabled || current === count"
      :aria-label="text.next"
      @click="go(current + 1)"
    >
      <LpIcon name="lucide:chevron-right" :size="16" />
    </button>
    <LazyMenu v-if="pagerMenu.wanted.value" v-bind="pagerMenu.props" />
    <PageJump
      v-if="jump"
      v-model:open="jumpOpen"
      :page="current"
      :count="count"
      :label="jump.label"
      :go="jump.go"
      @go="go"
      @restore="focusCurrent"
    />
  </nav>
</template>
