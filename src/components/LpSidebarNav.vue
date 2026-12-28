<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * Inner body of LpSidebar: the section/item list plus the loading skeleton and
 * the sliding active pill. Split out so LpSidebar can render the exact same nav
 * in two shells — the static desktop rail and the swipeable mobile drawer —
 * without duplicating markup. Not exported on its own; an LpSidebar detail.
 */
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from "reka-ui"
import { computed, ref } from "vue"
import LpBadge from "./LpBadge.vue"
import LpContextMenu from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpScrollArea from "./LpScrollArea.vue"
import LpSkeleton from "./LpSkeleton.vue"
import LpSidebarRow from "./LpSidebarRow.vue"
import LpTooltip from "./LpTooltip.vue"
import LpCollapse from "./LpCollapse.vue"
import { useDragDrop } from "../composables/useDragDrop"
import { resolveLink } from "./link"
import { waiting, type SidebarItem, type SidebarSection, type SidebarSectionAction, type SidebarSize } from "./sidebar"
import { useLinkComponent } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    /** Normalised section list (LpSidebar collapses items/sections into this). */
    groups: SidebarSection[]
    /** Shared layoutId so the active pill flies between desktop/drawer renders. */
    pillId: string
    itemActive: (item: SidebarItem) => boolean
    loading?: boolean
    skeletonRows?: number
    skeletonHeader?: boolean
    /**
     * Keys of the groups currently folded away. The owner holds this so the
     * choice can outlive the component (a setting, a stored preference) — the
     * nav itself only reports the intent to change it.
     */
    collapsedKeys?: string[]
    /**
     * The active pill glides under the hovered item and springs back on leave,
     * as in LpTabs and LpTableOfContents. Off by default here, unlike those:
     * a sidebar is tall and the pointer crosses it on the way to the page
     * beside it, so a pill chasing every pass would flicker through a dozen
     * rows and hide the one thing a nav must keep in view, where you are. A
     * short rail (an app switcher, a settings list) can turn it on.
     */
    hoverFollow?: boolean
    /** Icons only, each row's name in a card beside it. */
    compact?: boolean
    /** With `compact`: each row a tile, its icon over a short label (the labelled rail). */
    labelled?: boolean
    /** Rows offer "Pin to top" in their menu; `pinned` are shown first. */
    pinnable?: boolean
    pinned?: SidebarItem[]
    previewDelay?: number
    labels: { pinned: string; pin: string; unpin: string; pinUp: string; pinDown: string; dropToPin: string; expand: string }
    /** Row size; see SidebarSize. */
    size?: SidebarSize
    /** LpSidebar's `ui`: this reads its section, row and pill. */
    ui?: UiOverrides<"section" | "row" | "pill">
  }>(),
  { skeletonRows: 6, skeletonHeader: false, collapsedKeys: () => [], hoverFollow: false, pinned: () => [], previewDelay: 900, size: "md" },
)

const emit = defineEmits<{
  (e: "activate", item: SidebarItem): void
  (e: "toggle-section", key: string, collapsed: boolean): void
  (e: "toggle-pin", id: string): void
  /** Pin this page in front of `before` (`null`: at the end), or move it there if pinned already. */
  (e: "move-pin", id: string, before: string | null): void
}>()

/** `key` when the app set one, else the title — see SidebarSection.key. */
function sectionKey(section: SidebarSection): string {
  return section.key ?? section.title ?? ""
}

/*
 * A group folds only when the app both allows it and is not the group the
 * reader is standing in: folding away the page you are on hides your own
 * location, which is the one row a nav must always show.
 */
const foldedKeys = computed(() => {
  const holdsActive = new Set(
    props.groups
      .filter((g) => g.items.some((i) => props.itemActive(i) || onPath(i)))
      .map(sectionKey),
  )
  return new Set(
    props.collapsedKeys.filter((k) => k && !holdsActive.has(k)),
  )
})

function isOpen(section: SidebarSection): boolean {
  // Compact, a group has no heading to unfold it by.
  return props.compact || !foldedKeys.value.has(sectionKey(section))
}

const hovered = ref<string | null>(null)

function hover(item: SidebarItem) {
  if (props.hoverFollow && !item.disabled) hovered.value = item.id
}

/** The pill sits under the hovered item while following hover, else the active one. */
function pillUnder(item: SidebarItem): boolean {
  return hovered.value ? hovered.value === item.id : props.itemActive(item)
}

/** One of the item's pages is the current one. */
function onPath(item: SidebarItem): boolean {
  return !!item.children?.some((c) => props.itemActive(c))
}

// Pages under a row open with the current page among them and otherwise when
// asked; the asked-for ones are remembered for as long as the nav lives.
const opened = ref(new Set<string>())
function expanded(item: SidebarItem): boolean {
  return onPath(item) || opened.value.has(item.id)
}
function toggle(item: SidebarItem) {
  const next = new Set(opened.value)
  if (next.has(item.id)) next.delete(item.id)
  else next.add(item.id)
  opened.value = next
}

const pinnedIds = computed(() => new Set(props.pinned.map((i) => i.id)))
function menuOf(item: SidebarItem) {
  const own = item.menu ?? []
  if (!props.pinnable) return own
  const pinned = pinnedIds.value.has(item.id)
  const at = props.pinned.findIndex((i) => i.id === item.id)
  return [
    ...own,
    {
      label: pinned ? props.labels.unpin : props.labels.pin,
      icon: pinned ? "lucide:pin-off" : "lucide:pin",
      separatorBefore: own.length > 0,
      onSelect: () => emit("toggle-pin", item.id),
    },
    ...(pinned && props.pinned.length > 1
      ? [
          { label: props.labels.pinUp, icon: "lucide:arrow-up", disabled: at <= 0, onSelect: () => emit("move-pin", item.id, props.pinned[at - 1]!.id) },
          { label: props.labels.pinDown, icon: "lucide:arrow-down", disabled: at >= props.pinned.length - 1, onSelect: () => emit("move-pin", item.id, props.pinned[at + 2]?.id ?? null) },
        ]
      : []),
  ]
}

/*
 * Pins by dragging: a pinned page moves within the pinned block, and a page
 * from the list below drops into it to be pinned there. Dragging is the
 * shortcut; the row's menu pins, unpins and moves too. While a page is held
 * and nothing is pinned yet, an empty place to drop it on opens at the top.
 */
const dndRoot = ref<HTMLElement | null>(null)
const dnd = useDragDrop<string, string>({
  root: dndRoot,
  enabled: () => props.pinnable,
  onDrop: (id, _zone, _from, place) => emit("move-pin", id, place.before),
})
const showPinned = computed(() => props.pinned.length > 0 || (props.pinnable && dnd.dragging.value !== null))

/*
 * The keyboard, as a tree: arrows walk the rows that are showing, right and
 * left open and close a group or the pages under a row (left from such a page
 * goes back to its row), Home and End jump to the ends, and typing jumps to the
 * next row starting with what was typed. Tab still reaches every row, so this
 * only adds a faster way through a long nav.
 */
let typed = ""
let typedAt = 0

function onKey(event: KeyboardEvent) {
  const box = event.currentTarget as HTMLElement
  const list = [...box.querySelectorAll<HTMLElement>("[data-lp-nav-row]")].filter((r) => r.offsetParent !== null)
  // The rows' own document: inside an LpFrame the page's only knows the iframe.
  const at = list.indexOf(box.ownerDocument.activeElement as HTMLElement)
  if (at < 0) return
  const row = list[at]!
  const go = (i: number) => {
    event.preventDefault()
    list[(i + list.length) % list.length]?.focus()
  }
  switch (event.key) {
    case "ArrowDown":
      return go(at + 1)
    case "ArrowUp":
      return go(at - 1)
    case "Home":
      return go(0)
    case "End":
      return go(list.length - 1)
    case "ArrowRight":
    case "ArrowLeft": {
      const open = event.key === "ArrowRight"
      const toggle = row.hasAttribute("aria-expanded")
        ? row
        : row.parentElement?.querySelector<HTMLElement>(":scope > button[aria-expanded]")
      if (toggle && (toggle.getAttribute("aria-expanded") === "true") !== open) {
        event.preventDefault()
        toggle.click()
        return
      }
      if (!open && row.dataset.lpNavNested !== undefined) {
        for (let i = at - 1; i >= 0; i--) if (list[i]!.dataset.lpNavNested === undefined) return go(i)
      }
      return
    }
  }
  if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return
  const now = Date.now()
  typed = now - typedAt > 700 ? event.key : typed + event.key
  typedAt = now
  const needle = typed.toLocaleLowerCase()
  for (let k = 1; k <= list.length; k++) {
    const next = list[(at + k) % list.length]!
    if ((next.textContent ?? "").trim().toLocaleLowerCase().startsWith(needle)) return go(at + k)
  }
}

const SECTION = "lp-section:"
function sectionItem(section: SidebarSection): SidebarItem {
  const icon = section.icon ?? section.items.find((i) => i.icon)?.icon
  return {
    id: `${SECTION}${sectionKey(section)}`,
    label: section.title ?? "",
    icon,
    badge: section.badge,
    children: section.items,
  }
}

/* A heading's action: a link through the app's link component, else a button. */
const linkComponent = useLinkComponent()
function actionOf(action: SidebarSectionAction) {
  return (
    resolveLink(linkComponent.value, { to: action.to, href: action.href }) ?? {
      is: "button",
      props: { type: "button" },
    }
  )
}

function activate(item: SidebarItem) {
  if (item.id.startsWith(SECTION)) return
  if (item.children?.length && !item.to && !item.href) toggle(item)
  emit("activate", item)
}

// The nav fills the remaining height with a fixed gap between groups; a short sidebar needs both under the consumer's control.
const SKELETON_WIDTHS = ["55%", "70%", "45%", "62%", "50%", "68%"]

const { class: rootClass, attrs: rest } = useMergedAttrs(
  "flex min-h-0 flex-1 flex-col gap-4",
)

/* The space between groups and between rows, by size. */
const GROUP_GAP: Record<SidebarSize, string> = { sm: "gap-3", md: "gap-4", lg: "gap-5" }
const ROW_GAP: Record<SidebarSize, string> = { sm: "gap-px", md: "gap-0.5", lg: "gap-1" }
const rowGap = computed(() => ROW_GAP[props.size])

const ACTION =
  "lp-tap grid size-6 shrink-0 place-items-center rounded-small text-muted outline-none transition-[color,background-color,opacity] duration-(--duration-fast) hover:bg-ink/[0.06] hover:text-ink focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring group-hover/heading:opacity-100 group-focus-within/heading:opacity-100 opacity-0 [@media(hover:none)]:opacity-100"
const COMPACT_ACTION =
  "lp-tap ml-1 grid size-10 shrink-0 place-items-center rounded-control border border-dashed border-line text-muted outline-none transition-colors duration-(--duration-fast) hover:border-ink/30 hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"

/* The nav's parts live in the sidebar's `ui` (and lpConfig's `ui.sidebar`). */
const ui = useUi<"section" | "group" | "row" | "pill">(
  "sidebar",
  () => ({
    // As written: a heading may be a name someone gave, which capitals would change.
    section: "px-2 pb-1 pt-2 text-xs font-semibold text-muted",
    // A section heading that folds: the same label, as a control.
    group: "group/section mt-2 flex cursor-pointer items-center gap-2 rounded-control px-2 py-1 text-xs font-semibold text-muted outline-none transition-colors duration-[var(--duration-fast)] hover:bg-ink/[0.04] hover:text-ink focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    row: "",
    pill: "",
  }),
  () => props.ui,
)
// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// Loading skeleton: an optional identity row + a run of item rows, as an
// LpSkeleton wrapper so it pulses in phase with every other placeholder
// on the page and stops under reduced motion.
//
// min-h-full keeps the content as tall as the viewport so the #actions
// block's mt-auto can still pin it to the bottom.
</script>

<template>
  <LpSkeleton v-if="loading"
    :class="[rootClass, 'overflow-hidden']"
    v-bind="rest">
    <div v-if="skeletonHeader" class="flex items-center gap-3 px-1">
      <div class="lp-skeleton-item size-10 shrink-0 rounded-pill bg-surface-soft" />
      <div class="flex-1 space-y-2">
        <div class="lp-skeleton-item h-3.5 w-24 rounded-small bg-surface-soft" />
        <div class="lp-skeleton-item h-3 w-16 rounded-small bg-surface-soft/60" />
      </div>
    </div>
    <!-- Rows in the shape of the items they stand in for: an icon and a label
         of uneven width at the item's own height and padding, with a section
         label after the first three. A run of full-width bars read as a list
         of buttons, not as navigation. -->
    <div class="flex flex-col gap-1">
      <template v-for="n in skeletonRows" :key="n">
        <div v-if="n === 4" class="px-3 pb-1 pt-3">
          <div class="lp-skeleton-item h-2.5 w-20 rounded-small bg-surface-soft/60" />
        </div>
        <div class="flex h-9 items-center gap-3 px-3">
          <div class="lp-skeleton-item size-4 shrink-0 rounded-small bg-surface-soft" />
          <div class="lp-skeleton-item h-3 rounded-small bg-surface-soft" :style="{ width: SKELETON_WIDTHS[(n - 1) % SKELETON_WIDTHS.length] }" />
        </div>
      </template>
    </div>
  </LpSkeleton>

  <LpScrollArea
    v-else
    class="min-h-0 flex-1"
    :content-class="compact ? 'flex min-h-full flex-col gap-1' : `flex min-h-full flex-col ${GROUP_GAP[size]}`"
    @pointerleave="hovered = null"
  >
    <!-- `contents`: no box of its own, only somewhere for the rows' keys to bubble to. -->
    <div ref="dndRoot" class="contents" @keydown="onKey">
    <!-- Pinned pages come first and carry no pill: the same page further down
         already holds it, and one pill shared by two rows would jump between
         them. -->
    <LpCollapse :open="showPinned" fade>
    <div class="flex flex-col gap-0.5" data-drop-zone="pinned" data-drop-sort data-lp-pinned>
      <p v-if="!compact" :class="ui.section" data-part="section">
        {{ labels.pinned }}
      </p>
      <p
        v-if="!pinned.length"
        class="rounded-inner border border-dashed border-line px-3 py-2 text-xs text-muted transition-colors duration-(--duration-fast) in-data-[drop-over]:border-brand in-data-[drop-over]:text-brand"
        data-lp-pin-drop
      >{{ compact ? "" : labels.dropToPin }}</p>
      <LpSidebarRow
        v-for="item in pinned"
        :key="`pinned:${item.id}`"
        :item="item"
        :drag-key="pinnable ? item.id : undefined"
        :active="itemActive(item)"
        :pill="false"
        :pill-id="pillId"
        :compact="compact"
        :labelled="labelled"
        :size="size"
        :menu="menuOf(item)"
        :preview-delay="previewDelay"
        :item-active="itemActive"
        :row-class="ui.row"
        :pill-class="ui.pill"
        @activate="activate"
      >
        <template v-if="$slots.item" #default="slotProps"><slot name="item" v-bind="slotProps" /></template>
      </LpSidebarRow>
    </div>
    </LpCollapse>
    <template v-for="(section, si) in groups" :key="sectionKey(section) || si">
    <!-- Compact, a group that folds is one icon: its pages open in the card
         beside it, as a page's own pages do. A hundred initials in a column
         would be no nav at all. -->
    <div v-if="compact && section.collapsible && section.title" class="flex flex-col" :class="rowGap">
      <LpSidebarRow
        :item="sectionItem(section)"
        :active="false"
        :pill="false"
        :pill-id="pillId"
        compact
        :labelled="labelled"
        group
        :on-path="section.items.some((i) => itemActive(i) || onPath(i))"
        :preview-delay="previewDelay"
        :item-active="itemActive"
        @activate="activate"
      />
      <LpTooltip v-if="section.action" :content="section.action.label" label side="right">
        <component
          :is="actionOf(section.action).is"
          v-bind="actionOf(section.action).props"
          :class="COMPACT_ACTION"
          data-lp-section-action
          @click="section.action.onSelect?.()"
        >
          <LpIcon :name="section.action.icon ?? 'lucide:plus'" :size="16" />
        </component>
      </LpTooltip>
    </div>
    <CollapsibleRoot
      v-else
      as="div"
      class="flex flex-col"
      :class="rowGap"
      :open="isOpen(section)"
      :disabled="!section.collapsible || !section.title"
      @update:open="(o: boolean) => emit('toggle-section', sectionKey(section), !o)"
    >
      <!-- A plain heading while the group is fixed; a control once it folds,
           because a thing that reacts to a click must look like one. -->
      <div v-if="compact && (si > 0 || pinned.length)" class="mx-3 mb-1 border-t border-line" />
      <!-- The heading and its action side by side: the action is a control of
           its own, never inside the fold button. -->
      <div v-else-if="!compact && section.title" class="group/heading flex items-end gap-1">
      <CollapsibleTrigger
        v-if="section.collapsible"
        data-lp-nav-row
        :class="[ui.group, 'min-w-0 flex-1']"
        data-part="group"
      >
        <LpIcon
          v-if="section.icon"
          :name="section.icon"
          :size="14"
          class="shrink-0"
        />
        <span class="min-w-0 flex-1 truncate text-left"><slot name="section" :section="section" :open="isOpen(section)">{{ section.title }}</slot></span>
        <!-- The count stands in for the items while they are hidden, so a
             folded group still says how much is inside it.

             It is always rendered and merely fades, never removed: taking it
             out of the row changes the heading's height, and a heading that
             resizes under the cursor makes its own click feel like a misfire. -->
        <span
          v-if="section.items.some(waiting)"
          class="size-1.5 shrink-0 rounded-full bg-brand transition-opacity duration-[var(--duration-fast)] motion-reduce:transition-none"
          :class="isOpen(section) ? 'opacity-0' : 'opacity-100'"
        />
        <!-- The group's own badge stays in view, folded or not, in place of the count. -->
        <LpBadge v-if="section.badge != null" tone="neutral" size="sm" class="shrink-0 normal-case tracking-normal">{{ section.badge }}</LpBadge>
        <LpBadge
          v-else
          tone="neutral"
          class="shrink-0 transition-opacity duration-[var(--duration-fast)] motion-reduce:transition-none"
          :class="isOpen(section) ? 'opacity-0' : 'opacity-100'"
          :aria-hidden="isOpen(section) || undefined"
        >
          {{ section.items.length }}
        </LpBadge>
        <LpIcon
          name="lucide:chevron-down"
          :size="14"
          class="shrink-0 text-muted transition-transform duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] group-data-[state=closed]/section:-rotate-90 motion-reduce:transition-none"
        />
      </CollapsibleTrigger>
      <p
        v-else
        :class="[ui.section, 'flex min-w-0 flex-1 items-center gap-2']"
        data-part="section"
      >
        <span class="min-w-0 flex-1 truncate"><slot name="section" :section="section" :open="true">{{ section.title }}</slot></span>
        <LpBadge v-if="section.badge != null" tone="neutral" size="sm" class="shrink-0 normal-case tracking-normal">{{ section.badge }}</LpBadge>
      </p>
      <LpTooltip v-if="section.action" :content="section.action.label" label>
        <component
          :is="actionOf(section.action).is"
          v-bind="actionOf(section.action).props"
          :class="ACTION"
          data-lp-section-action
          @click="section.action.onSelect?.()"
        >
          <LpIcon :name="section.action.icon ?? 'lucide:plus'" :size="14" />
        </component>
      </LpTooltip>
      </div>

      <CollapsibleContent
        :class="rowGap"
        class="flex flex-col overflow-hidden data-[state=open]:animate-[collapsible-down_260ms_var(--ease-emphasized)] data-[state=closed]:animate-[collapsible-up_200ms_var(--ease-emphasized)] motion-reduce:animate-none"
      >
      <template v-for="item in section.items" :key="item.id">
        <LpSidebarRow
          :item="item"
          :drag-key="pinnable && !item.disabled ? item.id : undefined"
          :active="itemActive(item)"
          :pill="pillUnder(item)"
          :pill-id="pillId"
          :compact="compact"
          :labelled="labelled"
          :size="size"
          :menu="menuOf(item)"
          :expandable="!compact && !!item.children?.length"
          :expanded="expanded(item)"
          :on-path="onPath(item)"
          :preview-delay="previewDelay"
          :hovered="hovered === item.id"
          :expand-label="labels.expand"
          :item-active="itemActive"
          :row-class="ui.row"
          :pill-class="ui.pill"
          @activate="activate"
          @hover="hover"
          @toggle="toggle(item)"
        >
          <template v-if="$slots.item" #default="slotProps"><slot name="item" v-bind="slotProps" /></template>
        </LpSidebarRow>
        <CollapsibleRoot v-if="!compact && item.children?.length" :open="expanded(item)">
          <CollapsibleContent
            class="flex flex-col gap-0.5 overflow-hidden data-[state=open]:animate-[collapsible-down_220ms_var(--ease-emphasized)] data-[state=closed]:animate-[collapsible-up_180ms_var(--ease-emphasized)] motion-reduce:animate-none"
          >
            <LpSidebarRow
              v-for="child in item.children"
              :key="child.id"
              nested
              :size="size"
              :item="child"
              :active="itemActive(child)"
              :pill="pillUnder(child)"
              :pill-id="pillId"
              :menu="menuOf(child)"
              :preview-delay="previewDelay"
              :hovered="hovered === child.id"
              :item-active="itemActive"
              :row-class="ui.row"
              :pill-class="ui.pill"
              @activate="activate"
              @hover="hover"
            >
              <template v-if="$slots.item" #default="slotProps"><slot name="item" v-bind="slotProps" /></template>
            </LpSidebarRow>
          </CollapsibleContent>
        </CollapsibleRoot>
      </template>
      </CollapsibleContent>
      <LpTooltip v-if="compact && section.action" :content="section.action.label" label side="right">
        <component
          :is="actionOf(section.action).is"
          v-bind="actionOf(section.action).props"
          :class="COMPACT_ACTION"
          data-lp-section-action
          @click="section.action.onSelect?.()"
        >
          <LpIcon :name="section.action.icon ?? 'lucide:plus'" :size="16" />
        </component>
      </LpTooltip>
    </CollapsibleRoot>
    </template>
    </div>
  </LpScrollArea>
</template>
