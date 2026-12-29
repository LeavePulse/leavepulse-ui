<script lang="ts">
/** A sidebar row's parts, for its `ui` prop, `lpConfig({ ui: { sidebarRow } })` and `[data-part]` CSS. */
export type SidebarRowPart = "root" | "row" | "pill" | "progress" | "icon" | "status" | "label" | "keys" | "badge" | "toggle" | "card" | "cardHeader" | "cardItem"
</script>

<script setup lang="ts">
/*
 * One row of LpSidebarNav: the link or button, its active pill, icon, label,
 * count and keys, its right-click menu and the card beside it. A page, a page
 * under another and a pinned page are drawn by this one component, so the
 * three never disagree on what a row looks like. Not exported on its own.
 *
 * The card beside the row does two jobs that are one mechanism: in a compact
 * sidebar it is the row's name (and the pages under it), since the row shows
 * only an icon; with a `preview` it is a glance at the page before going there.
 */
import { clamp } from "../composables/clamp"
import { Motion } from "motion-v"
import { computed, onBeforeUnmount, ref, watch } from "vue"
import { useLocale } from "../composables/useLocale"
import { usePillTransition } from "../composables/usePillTransition"
import { useLabels, useLinkComponent } from "../composables/useLpConfig"
import { mergeClass } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useFillSelection } from "../looks/look"
import LpBadge from "./LpBadge.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpHoverCard from "./LpHoverCard.vue"
import LpIcon from "./LpIcon.vue"
import LpKeys from "./LpKeys.vue"
import LpNumberFlow from "./LpNumberFlow.vue"
import { waiting, type SidebarItem, type SidebarSize } from "./sidebar"
import { resolveLink, type ResolvedLink } from "./link"
import LpStatus from "./LpStatus.vue"
import { TONE_COLOR } from "./meter"
import { STATUS_LABELS, STATUS_LOOK, type StatusKind } from "./status"
import PanelScrollbar from "./PanelScrollbar.vue"

const props = withDefaults(
  defineProps<{
    item: SidebarItem
    active: boolean
    /** The pill sits under this row (active, or hovered while following hover). */
    pill: boolean
    pillId: string
    compact?: boolean
    /** With `compact`: a tile, the icon over a short label, instead of the icon alone. */
    labelled?: boolean
    /** A folded group standing in for its pages: a click opens its card. */
    group?: boolean
    /** A page under another: indented, a size smaller. */
    nested?: boolean
    /** Row size; see SidebarSize. A compact row keeps its square either way. */
    size?: SidebarSize
    menu?: ContextMenuItemDef[]
    /** Has pages under it; `expanded` says whether they show. */
    expandable?: boolean
    expanded?: boolean
    /** One of its pages is the current one: the row reads as on the path. */
    onPath?: boolean
    previewDelay?: number
    hovered?: boolean
    expandLabel?: string
    itemActive?: (item: SidebarItem) => boolean
    /** The sidebar's `ui.row`, merged over the row's own. */
    rowClass?: string
    /** The sidebar's `ui.pill`, merged over the active marker's own. */
    pillClass?: string
    /** The row can be picked up and dropped by this key (pinned pages and pages to pin, see useDragDrop). */
    dragKey?: string
    /**
     * Classes for the row's parts: root (the box holding the row and its
     * toggle), row (the link or button), pill (the active marker), progress
     * (the busy bar), icon, status (the light on its corner), label, keys (the shortcut shown on hover), badge
     * (the count), toggle (the expand chevron), card (the hover card's
     * content), cardHeader (its title line), cardItem (a page listed in it).
     */
    ui?: UiOverrides<SidebarRowPart>
  }>(),
  { previewDelay: 900, menu: () => [], size: "md" },
)

const emit = defineEmits<{
  (e: "activate", item: SidebarItem): void
  (e: "hover", item: SidebarItem): void
  (e: "toggle"): void
}>()

const locale = useLocale()
const pillTransition = usePillTransition()
const linkComponent = useLinkComponent()

/*
 * A disabled item is always a disabled button: an anchor cannot be disabled,
 * and the old enabled-button fallback for a disabled link stayed focusable.
 */
function rowOf(item: SidebarItem): ResolvedLink {
  const link = item.disabled ? null : resolveLink(linkComponent.value, { to: item.to, href: item.href })
  if (link) return link
  return { is: "button", props: { type: "button", disabled: item.disabled || undefined } }
}

// A count that grows pulses once: a number that changes in place is easy to
// miss in the corner of the eye, and the nav is exactly the corner of the eye.
const bumped = ref(false)
let bumpTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => props.item.badge,
  (now, was) => {
    if (typeof now !== "number" || typeof was !== "number" || now <= was) return
    bumped.value = true
    clearTimeout(bumpTimer)
    bumpTimer = setTimeout(() => (bumped.value = false), 1200)
  },
)
onBeforeUnmount(() => clearTimeout(bumpTimer))

/** A compact row without an icon shows the first letters of its name. */
const initials = computed(() =>
  props.item.label
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => [...w][0])
    .join(""),
)

// Something waiting on a page under this row shows on the row while those pages
// are out of sight, folded away or behind a compact icon: otherwise closing a
// group would hide that anything is waiting in it.
const hidden = computed(() => (props.compact || !props.expanded) && !!props.item.children?.some(waiting))
const hasBadge = computed(() => props.item.badge != null || !!props.item.dot || hidden.value)
const card = computed(() => !props.item.disabled && (props.compact || !!props.item.preview))

// A folded group with no page of its own is reached only through its card, so
// a click opens the card rather than waiting for the pointer to rest: a click
// that does nothing on a nav icon reads as broken.
const cardOpen = ref(false)
const opensCard = computed(() => props.compact && props.group && !!props.item.children?.length)
function press(): void {
  if (opensCard.value) {
    cardOpen.value = !cardOpen.value
    return
  }
  emit("activate", props.item)
}
const fill = useFillSelection()

/* The expanded row's padding and text, and its icon's size, by row size. */
const ROW_SIZE: Record<SidebarSize, { row: string; nested: string; icon: number }> = {
  sm: { row: "gap-2.5 px-2.5 py-1.5 text-[13px]", nested: "gap-2 py-1 pl-8 pr-2.5 text-xs", icon: 16 },
  md: { row: "gap-3 px-3 py-2 text-sm", nested: "gap-2.5 py-1.5 pl-9 pr-3 text-[13px]", icon: 17 },
  lg: { row: "gap-3 px-3 py-2.5 text-[15px]", nested: "gap-2.5 py-2 pl-9 pr-3 text-sm", icon: 18 },
}
const sized = computed(() => ROW_SIZE[props.size])
const ui = useUi<SidebarRowPart>(
  "sidebarRow",
  () => ({
    root: "relative flex flex-col",
    row: mergeClass(
      "group/item relative flex items-center rounded-control font-medium outline-none transition-colors duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
      props.compact && props.labelled
        ? `mx-auto w-[4.25rem] flex-col justify-center gap-1 px-1 py-2 text-xs ${props.onPath && !props.active ? "bg-ink/[0.06]" : ""}`
        : props.compact ? `ml-1 size-10 justify-center ${props.onPath && !props.active ? "bg-ink/[0.06]" : ""}` : props.nested ? sized.value.nested : sized.value.row,
      props.item.disabled
        ? "cursor-not-allowed text-muted/50"
        : props.active || props.hovered || props.onPath
          ? "text-ink"
          : "text-muted hover:text-ink",
    ),
    pill: fill.value ? "absolute inset-0 z-0 rounded-control bg-selected" : "absolute inset-0 z-0 rounded-control bg-brand-soft",
    progress: "pointer-events-none absolute bottom-0.5 z-10 h-0.5 overflow-hidden rounded-pill bg-brand/15",
    icon: "relative z-10 shrink-0",
    status: "absolute -bottom-0.5 -right-0.5 size-2 rounded-full ring-2 ring-surface-raised transition-[background-color] duration-(--duration-medium)",
    label: "relative z-10 min-w-0 flex-1 truncate text-left",
    keys: "pointer-events-none absolute right-2 z-10 rounded-small bg-surface-raised/90 opacity-0 transition-opacity duration-(--duration-fast) group-hover/item:opacity-100 group-focus-visible/item:opacity-100",
    badge: "relative z-10 shrink-0",
    toggle: "lp-tap absolute right-2 top-1/2 z-20 grid size-6 -translate-y-1/2 place-items-center rounded-small text-muted outline-none transition-colors hover:bg-ink/[0.06] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
    card: props.item.preview ? "flex flex-col" : "flex flex-col gap-0.5",
    cardHeader: props.item.preview
      ? "flex items-center gap-2 border-b border-line px-3 py-2 text-sm font-medium text-ink"
      : "flex items-center gap-2 px-2 py-1 text-sm font-medium text-ink",
    cardItem: "flex shrink-0 items-center gap-2 rounded-control px-2 py-1.5 text-left text-[13px] outline-none lp-state hover:bg-ink/[0.05] focus-visible:ring-2 focus-visible:ring-ring",
  }),
  () => props.ui,
)
/* The state of what the row opens, in LpStatus's words and colours. */
const stateNames = useLabels<Record<StatusKind, string>>("status", STATUS_LABELS)
const stateWord = computed(() => (props.item.status ? (props.item.status.label ?? stateNames.value[props.item.status.state]) : ""))
const stateColor = computed(() => (props.item.status ? TONE_COLOR[props.item.status.tone ?? STATUS_LOOK[props.item.status.state].tone] : undefined))
const delay = computed(() => (props.compact && !props.item.preview ? 250 : props.previewDelay))
</script>

<template>
  <LpHoverCard
      v-model:open="cardOpen"
      :disabled="!card"
      side="right"
      align="start"
      :side-offset="compact ? 12 : 16"
      :open-delay="delay"
      :close-delay="120"
      touch="none"
      :panel-class="item.preview ? 'w-80 p-0 overflow-hidden' : 'w-56 p-2'"
    >
      <!-- The card anchors on a plain box: the context menu inside it renders a
           fragment, which an as-child trigger cannot take. -->
      <template #trigger>
        <div :class="ui.root" data-lp-sidebar-row data-part="root">
        <LpContextMenu :items="menu" :title="(item.menuTitle ?? item.label) || undefined" :title-icon="item.icon">
        <component
          :is="rowOf(item).is"
          v-bind="rowOf(item).props"
          :aria-current="active ? 'page' : undefined"
          :aria-disabled="item.disabled || undefined"
          :aria-label="compact ? [item.label, stateWord].filter(Boolean).join(', ') : undefined"
          data-lp-nav-row
          :data-drag-key="dragKey"
          :aria-keyshortcuts="item.hotkey"
          :aria-busy="item.busy ? true : undefined"
          :data-lp-nav-nested="nested || undefined"
          :class="rowClass ? mergeClass(ui.row, rowClass) : ui.row"
          data-part="row"
          :data-active="active ? '' : undefined"
          :aria-expanded="opensCard ? cardOpen : undefined"
          @click="press"
          @pointerenter="emit('hover', item)"
        >
          <span
            v-if="item.busy !== undefined && item.busy !== false"
            :class="[ui.progress, compact ? 'inset-x-2' : 'inset-x-3']"
            data-part="progress"
          >
            <span
              v-if="typeof item.busy === 'number'"
              class="block h-full rounded-pill bg-brand transition-[width] duration-(--duration-medium) ease-[var(--ease-emphasized)]"
              :style="{ width: `${Math.round(clamp(item.busy, 0, 1) * 100)}%` }"
            />
            <span v-else class="lp-sweep absolute inset-y-0 left-0 w-2/5 rounded-pill bg-brand" />
          </span>
          <Motion v-if="pill" :layout-id="pillId" :transition="pillTransition" :class="pillClass ? mergeClass(ui.pill, pillClass) : ui.pill" data-part="pill" />
          <slot :item="item" :active="active">
            <span v-if="item.icon" :class="ui.icon" data-part="icon">
              <LpIcon :name="item.icon" :size="nested ? sized.icon - 2 : compact ? 17 : sized.icon" class="transition-colors" :class="active && !fill ? 'text-brand' : ''" />
              <!-- Compact, the count has no room: a dot on the icon says there is one. -->
              <span
                v-if="compact && hasBadge"
                class="absolute -right-1 -top-1 size-2 rounded-full bg-brand ring-2 ring-surface-raised"
                :class="bumped ? 'animate-pulse' : ''"
                data-lp-ambient
              />
              <span v-if="item.status" :class="ui.status" :style="{ backgroundColor: stateColor }" aria-hidden="true" data-part="status" />
            </span>
            <span v-else-if="compact" class="relative z-10 text-xs font-semibold uppercase">{{ initials }}</span>
            <span v-if="compact && labelled" class="relative z-10 block w-full truncate text-center leading-tight" data-part="label">{{ item.label }}</span>
            <span v-else-if="nested" class="relative z-10 size-1 shrink-0 rounded-full bg-current opacity-50" />
            <template v-if="!compact">
              <span :class="ui.label" data-part="label">{{ item.label }}<span v-if="stateWord" class="sr-only">, {{ stateWord }}</span></span>
              <!-- Over the row's end and only where nothing else sits there: in
                   the flow, keys that show on hover would take the label's
                   width even while hidden. -->
              <LpKeys
                v-if="item.hotkey && !hasBadge && !expandable"
                :combo="item.hotkey"
                size="sm"
                aria-hidden="true"
                :class="ui.keys"
                data-part="keys"
              />
              <span v-if="hasBadge && item.badge == null" class="relative z-10 size-2 shrink-0 rounded-full bg-brand" />
              <LpBadge v-if="item.badge != null" :tone="active ? 'brand' : 'neutral'" :class="ui.badge" data-part="badge">
                <span v-if="bumped" class="absolute inset-0 animate-ping rounded-pill bg-brand/30" data-lp-ambient />
                <LpNumberFlow v-if="typeof item.badge === 'number'" :value="item.badge" grouped :locale="locale" :animate-on-mount="false" />
                <template v-else>{{ item.badge }}</template>
              </LpBadge>
              <span v-if="expandable" class="w-5 shrink-0" aria-hidden="true" />
            </template>
          </slot>
        </component>
        </LpContextMenu>
        <!-- Beside the row, not inside it: a control within the link or button
             would be one control to a screen reader, and the pages under a
             link have to open without following it. -->
        <button
          v-if="expandable && !compact"
          type="button"
          :class="ui.toggle"
          data-part="toggle"
          :aria-label="expandLabel"
          :aria-expanded="expanded"
          @click="emit('toggle')"
        >
          <LpIcon
            name="lucide:chevron-right"
            :size="14"
            class="transition-transform duration-(--duration-fast) ease-[var(--ease-emphasized)] motion-reduce:transition-none"
            :class="expanded ? 'rotate-90' : ''"
          />
        </button>
        </div>
      </template>

      <div v-if="item.preview" :class="ui.card" data-part="card">
        <div v-if="compact" :class="ui.cardHeader" data-part="cardHeader">
          <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
          <LpStatus v-if="item.status" :state="item.status.state" :label="item.status.label" :tone="item.status.tone" size="sm" :menu="false" />
          <LpKeys v-if="item.hotkey" :combo="item.hotkey" size="sm" />
        </div>
        <component :is="item.preview" />
      </div>
      <div v-else :class="ui.card" data-part="card">
        <div :class="ui.cardHeader" data-part="cardHeader">
          <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
          <LpStatus v-if="item.status" :state="item.status.state" :label="item.status.label" :tone="item.status.tone" size="sm" :menu="false" />
          <LpBadge v-if="item.badge != null" tone="neutral">{{ typeof item.badge === "number" ? item.badge.toLocaleString(locale) : item.badge }}</LpBadge>
          <LpKeys v-if="item.hotkey" :combo="item.hotkey" size="sm" />
        </div>
        <div v-if="item.children?.length" class="flex max-h-[min(70dvh,30rem)] flex-col gap-0.5 overflow-y-auto">
          <PanelScrollbar />
          <component
            :is="rowOf(child).is"
            v-for="child in item.children"
            :key="child.id"
            v-bind="rowOf(child).props"
            :aria-current="itemActive?.(child) ? 'page' : undefined"
            :class="[ui.cardItem, child.disabled ? 'opacity-50' : itemActive?.(child) ? 'text-brand' : 'text-muted hover:text-ink']"
            data-part="cardItem"
            @click="emit('activate', child)"
          >
            <LpIcon v-if="child.icon" :name="child.icon" :size="15" class="shrink-0" />
            <span class="min-w-0 flex-1 truncate">{{ child.label }}</span>
            <LpBadge v-if="child.badge != null" tone="neutral">{{ child.badge }}</LpBadge>
          </component>
        </div>
      </div>
    </LpHoverCard>
</template>
