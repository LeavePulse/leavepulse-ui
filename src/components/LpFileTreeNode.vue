<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** A file tree row's parts, for its `ui` prop, `lpConfig({ ui: { fileTreeNode } })` and `[data-part]` CSS. */
export type FileTreeNodePart =
  | "root" | "row" | "guide" | "chevron" | "check" | "icon" | "name" | "rename" | "renameError"
  | "count" | "meta" | "modified" | "size" | "branch"
</script>

<script setup lang="ts">
/*
 * One row of LpFileTree plus its recursively rendered children. Split out so the
 * tree can recurse without LpFileTree importing itself, and so the row's
 * indent/expand/selection logic lives in one place. Not exported on its own; an
 * LpFileTree detail.
 *
 * Roving tabindex: exactly one row in the whole tree is focusable at a time
 * (the one matching `focusedId`), which is what a11y expects of role="tree" —
 * Tab enters the tree once, arrows move within it. The parent owns that state.
 *
 * Each open folder draws a hairline guide down its branch, under its chevron;
 * the guide of the branch holding the selection (or the pointer) brightens.
 * The selected row draws no background of its own: the tree slides one
 * highlight between rows. Rows picked besides it in `multiple` keep their own.
 */
import { Comment, computed, inject, isVNode, nextTick, onBeforeUnmount, ref, useId, watch, type FunctionalComponent, type Slot, type VNode } from "vue"
import {
  FILE_TREE_RENDER_ALL,
  FILE_TREE_VIEW_ROWS,
  fileIcon,
  formatModified,
  formatSize,
  renameSelectionEnd,
  sortNodes,
  type FileNode,
  type FileTreeRowSlotProps,
  type NodeStats,
} from "./fileTree"
import LpBadge from "./LpBadge.vue"
import LpCheckbox from "./LpCheckbox.vue"
import LpCollapse from "./LpCollapse.vue"
import LpContextMenu from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpLoader from "./LpLoader.vue"
import LpRollingText from "./LpRollingText.vue"
import { staggerDelay } from "./reveal"
import { useLocale } from "../composables/useLocale"
import { clamp } from "../composables/clamp"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useTextHistory } from "../composables/useTextHistory"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = defineProps<{
  node: FileNode
  /** Nesting depth, 0 at the root — drives the indent guide and aria-level. */
  depth: number
  /** Px each level steps in. */
  indent: number
  /**
   * Whether any entry in the tree has a `menu`. Without one no row mounts a
   * context menu at all: in a folder of thousands it was most of what a row cost.
   */
  menus?: boolean
  /** The folder whose branch holds the selection: its guide brightens. */
  activeBranchId?: string
  expanded: Set<string>
  loading: Set<string>
  selectedId?: string
  focusedId?: string
  sort: boolean
  /** Rendered size of the row's icon, in px. */
  iconSize: number
  /** Draw the type-derived icon when the node names none. Off: only `node.icon`. */
  typeIcons?: boolean
  /** Render a tri-state checkbox per row (multi-select mode). */
  checkable: boolean
  checked: Set<string>
  /** Per-node state, derived once by the root for the whole tree. */
  stats: Map<string, NodeStats>
  showSize: boolean
  showModified: boolean
  /** Rows picked with Ctrl and Shift, in `multiple` mode. */
  selectedIds?: ReadonlySet<string>
  multiple?: boolean
  /** The root flattens the tree to window it: this row renders alone, with its place stated. */
  flat?: boolean
  setSize?: number
  posInSet?: number
  /** Rows can be dragged; the root decides where they land. */
  movable?: boolean
  dropTargetId?: string
  /** The row being renamed, the text in its field and why that text cannot stand (empty: it can). */
  renamingId?: string
  renameValue?: string
  renameError?: string
  renameLabel?: string
  /**
   * Classes for the row's parts, handed down to the rows under it: root (the
   * list item), row (the tree item), guide (an indent line), chevron (the
   * expander's box), check (the checkbox), icon, name, rename (the rename
   * field), renameError (why the typed name cannot stand), count (the ticked-children badge), meta, modified, size, branch
   * (the list of children).
   */
  ui?: UiOverrides<FileTreeNodePart>
  /**
   * The tree's `row` slot, handed down as a prop rather than forwarded as a
   * slot. A forwarded slot is marked dynamic whenever the tree itself was given
   * none, and Vue then re-renders every child of a row each time the row
   * renders: a big folder mounting a batch a frame re-rendered every row it
   * already had, each batch. A prop changes only when the slot does.
   */
  rowSlot?: Slot<FileTreeRowSlotProps>
}>()

const emit = defineEmits<{
  (e: "select", node: FileNode): void
  (e: "toggle", node: FileNode): void
  (e: "focus", node: FileNode): void
  (e: "check", node: FileNode, value: boolean): void
  (e: "pick", node: FileNode, mode: "toggle" | "range"): void
  (e: "move-start", node: FileNode, event: DragEvent): void
  (e: "move-over", node: FileNode, event: DragEvent): void
  (e: "move-leave", node: FileNode): void
  (e: "move-drop", node: FileNode): void
  (e: "move-end"): void
  (e: "rename-input", value: string): void
  (e: "rename-commit", blurred?: boolean): void
  (e: "rename-cancel"): void
  /** A press that may become a sweep: on the tick (`checkable`), or a held row (`multiple`). */
  (e: "paint-press", node: FileNode, event: PointerEvent, on: "tick" | "row"): void
}>()

const isDir = computed(() => props.node.kind === "dir")
const isOpen = computed(() => isDir.value && props.expanded.has(props.node.id))
const isLoading = computed(() => props.loading.has(props.node.id))
const isSelected = computed(() => props.selectedId === props.node.id || !!props.selectedIds?.has(props.node.id))
// The selected row is under the tree's sliding highlight; only extra picks paint their own.
const paintsOwnPick = computed(() => props.selectedId !== props.node.id && !!props.selectedIds?.has(props.node.id))
/* The row's left edge, and where its chevron's centre (a branch guide) falls: padding + half the 16px chevron slot. */
const ROW_INSET = 6
const guideX = (depth: number) => depth * props.indent + ROW_INSET + 8
const isRenaming = computed(() => props.renamingId === props.node.id)
const renameErrorId = useId()
const isFocused = computed(() => props.focusedId === props.node.id)
// Only the caller's own icon when type icons are off (a tree of things that are not files).
const icon = computed(() => (props.node.icon || props.typeIcons !== false ? fileIcon(props.node, isOpen.value) : undefined))

// A directory with no `children` array hasn't been loaded yet — we can't know if
// it's empty, so it stays expandable and the caller fills it on `expand`.
const hasChildren = computed(() => isDir.value && (props.node.children?.length ?? 0) > 0)
const canExpand = computed(() => isDir.value && (props.node.children === undefined || hasChildren.value))

const children = computed(() => {
  const list = props.node.children ?? []
  return props.sort ? sortNodes(list) : list
})

/* The tree's `row` slot, drawn with the name as its fallback when it renders nothing. */
const RowLabel: FunctionalComponent<FileTreeRowSlotProps & { render: Slot<FileTreeRowSlotProps> }> = ({ render, node, depth, expanded, selected }) => {
  const out = render({ node, depth, expanded, selected })
  return out.some((vnode: VNode) => !isVNode(vnode) || vnode.type !== Comment) ? out : node.name
}
RowLabel.props = ["render", "node", "depth", "expanded", "selected"]

/* What a row is wrapped in when the tree has no menus: just the row. */
const NoMenu: FunctionalComponent<{ items?: unknown; title?: string; titleIcon?: string }> = (_, { slots }) => slots.default?.()
NoMenu.props = ["items", "title", "titleIcon"]

/*
 * A big folder (more than FIRST_ROWS entries) opens without a stall: the rows
 * that show between its own row and the bottom of the tree's view, and one
 * more, mount with the fold (FIRST_ROWS when the view is unknown), the rest
 * follow a batch a frame, under the fold's own animation. The click's frame
 * used to mount forty rows where six would show. A batch is sized to what the last one cost,
 * about FRAME_BUDGET_MS of work, so a slow machine gets smaller ones, not long
 * frames. The tree asks for everything at once (FILE_TREE_RENDER_ALL) when it
 * must reach a row not mounted yet: End, a reveal. Only the first
 * ANIMATED_ROWS rise in; past them a row is below the fold before it would be
 * seen, and a thousand running animations are a cost every frame.
 *
 * A folder shut before it was full keeps the rows it has: the ones still to come
 * used to mount all at once into the branch folding away. Opened again on the
 * way, it goes on from there; once folded away it starts over.
 */
const FIRST_ROWS = 40
const MIN_FIRST_ROWS = 4
const FIRST_BATCH = 8
const MIN_BATCH = 2
const FRAME_BUDGET_MS = 8
const ANIMATED_ROWS = 24
const renderAll = inject(FILE_TREE_RENDER_ALL, ref(0))
const viewRows = inject(FILE_TREE_VIEW_ROWS, () => undefined)
const rowEl = ref<HTMLElement | null>(null)
const limit = ref(0)
let growFrame = 0
let growWindow: Window | null = null
let batch = FIRST_BATCH
function stopGrowing() {
  if (growFrame) growWindow?.cancelAnimationFrame(growFrame)
  growFrame = 0
}
function grow() {
  growFrame = 0
  const view = growWindow
  if (!view) return
  const started = view.performance.now()
  const added = batch
  limit.value += added
  // Measured once the rows are rendered, which Vue does before the next tick.
  void nextTick(() => {
    const spent = Math.max(0.5, view.performance.now() - started)
    batch = clamp(Math.round((added * FRAME_BUDGET_MS) / spent), MIN_BATCH, 400)
    if (limit.value < children.value.length && !growFrame) growFrame = view.requestAnimationFrame(grow)
  })
}
/*
 * The rows that rise in with the fold, by id, picked when the branch opens and
 * kept: a row's class never changes after it mounts, so a row shifted into
 * the first ANIMATED_ROWS by an entry added or removed above it does not play
 * the rise again, and one added later (a live listing) is the tree's to move in.
 */
/* One style object per place, kept: a new one each render would re-render the row it goes on. */
const ROW_STYLES = Array.from({ length: ANIMATED_ROWS }, (_, i) => ({ "--row-delay": rowDelay(i) }))
let staggered = new Map<string, (typeof ROW_STYLES)[number]>()
watch(
  () => isOpen.value && hasChildren.value,
  (open) => {
    staggered = new Map(open ? children.value.slice(0, ANIMATED_ROWS).map((child, i) => [child.id, ROW_STYLES[i]!]) : [])
    stopGrowing()
    if (!open) return
    growWindow = typeof window === "undefined" ? null : window
    if (children.value.length <= FIRST_ROWS || !growWindow) {
      limit.value = Number.POSITIVE_INFINITY
      return
    }
    limit.value = Math.max(limit.value, clamp((viewRows(rowEl.value) ?? FIRST_ROWS) + 1, MIN_FIRST_ROWS, FIRST_ROWS))
    if (limit.value >= children.value.length) return
    batch = FIRST_BATCH
    growFrame = growWindow.requestAnimationFrame(grow)
  },
  { immediate: true },
)
function foldedAway() {
  if (!isOpen.value) limit.value = 0
}
watch(renderAll, () => {
  if (!isOpen.value) return
  stopGrowing()
  limit.value = Number.POSITIVE_INFINITY
})
onBeforeUnmount(stopGrowing)
const shownChildren = computed(() => (limit.value >= children.value.length ? children.value : children.value.slice(0, limit.value)))

/*
 * What a row under this one is drawn from, besides its own entry: every prop,
 * as one array that is new when any of them changed. The rows are memoized on
 * it, so a batch costs its own rows only. Without it each batch compared every
 * row already there, and the last of a thousand came in two a frame.
 */
const handedDown = computed(() => Object.values(props))

/*
 * What a row with nothing open under it is drawn from. The sets and ids above
 * are the whole tree's: a folder opening, the focus moving a row or a tick
 * changed them for every row, and each one there rendered again. Folding a
 * folder of two hundred files stood still for most of a second in Firefox. Such a row
 * takes from them only what is said of itself; an open folder hands them on,
 * so it goes by all of them. Opening one changes its key, so what it hands on
 * is never an old set.
 */
const WHOLE_TREE = new Set<string>([
  "node", "expanded", "loading", "selectedId", "focusedId", "checked", "stats", "selectedIds",
  "activeBranchId", "dropTargetId", "renamingId", "renameValue", "renameError", "setSize", "posInSet",
] satisfies (keyof typeof props)[])
const sharedLook = computed(() => Object.entries(props).filter(([name]) => !WHOLE_TREE.has(name)).map(([, value]) => value))
function drawnFrom(child: FileNode): unknown[] {
  const { id } = child
  if (child.children && props.expanded.has(id)) return [child, staggered.get(id), handedDown.value]
  const renaming = props.renamingId === id
  return [
    child, staggered.get(id), ...sharedLook.value,
    props.expanded.has(id), props.loading.has(id), props.selectedId === id, props.selectedIds?.has(id), props.focusedId === id,
    props.stats.get(id), props.dropTargetId === id,
    renaming, renaming ? props.renameValue : "", renaming ? props.renameError : "",
  ]
}

const stat = computed(() => props.stats.get(props.node.id))

const checkState = computed(() =>
  props.checkable ? (stat.value?.state ?? "unchecked") : "unchecked",
)

// A directory shows the rolled-up size of what's under it, so a backup picker
// can answer "how much is this folder" without expanding it.
// The app's locale (reka's ConfigProvider), so sizes and dates read the way
// the rest of its interface does.
const locale = useLocale()

const sizeLabel = computed(() => {
  if (!props.showSize) return ""
  const bytes = stat.value?.size
  return bytes === undefined ? "" : formatSize(bytes, locale.value)
})

/**
 * "3 / 12" on a directory whose subtree is partly ticked. Only shown while it
 * actually differs from the whole — a fully ticked or untouched folder reads
 * fine from the checkbox alone, and a count on every row would be noise.
 */
const countLabel = computed(() => {
  if (!props.checkable || !isDir.value) return ""
  const { checked = 0, total = 0 } = stat.value ?? {}
  return total && checked && checked < total ? `${checked} / ${total}` : ""
})

const modifiedLabel = computed(() =>
  props.showModified && props.node.modified !== undefined
    ? formatModified(props.node.modified, locale.value)
    : "",
)

/**
 * Per-row stagger for the reveal animation. Capped so a large directory doesn't
 * spend a second unfolding — past the cap every remaining row comes in together.
 */
function rowDelay(index: number): string {
  return `${staggerDelay(index, 0, 18, 10)}ms`
}

function onActivate(event: MouseEvent) {
  if (props.node.disabled) return
  emit("focus", props.node)
  if (props.multiple && (event.shiftKey || event.ctrlKey || event.metaKey)) {
    emit("pick", props.node, event.shiftKey ? "range" : "toggle")
    return
  }
  // A directory row toggles; a file row selects. Directories still emit select
  // so callers can drive a details panel off the highlighted entry.
  emit("select", props.node)
  if (isDir.value) emit("toggle", props.node)
}

const renameField = ref<HTMLInputElement | null>(null)
// Ctrl+Z that always works, a cleared or reformatted value included (see useTextHistory).
useTextHistory(renameField, { value: () => props.renameValue ?? "" })

// Opens on the name without its extension, so typing replaces only that.
watch(
  isRenaming,
  async (renaming) => {
    if (!renaming) return
    await nextTick()
    renameField.value?.focus()
    renameField.value?.setSelectionRange(0, renameSelectionEnd(props.node))
  },
  { immediate: true },
)

// The field keeps every key to itself: the tree would take the arrows and Home,
// and a dialog around it would close on the Escape that cancels the rename.
function onRenameKey(event: KeyboardEvent) {
  event.stopPropagation()
  if (event.key === "Enter") emit("rename-commit", false)
  else if (event.key === "Escape") emit("rename-cancel")
}

function onMoveStart(event: DragEvent) {
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move"
    // Firefox starts no drag without data.
    event.dataTransfer.setData("text/plain", props.node.name)
  }
  emit("move-start", props.node, event)
}

// A node is a list row whose min-width the consumer may need to release when the tree scrolls horizontally.
const ui = useUi<FileTreeNodePart>(
  "fileTreeNode",
  () => ({
    root: "min-w-0",
    row: "group/row relative flex min-w-0 cursor-pointer select-none items-center gap-1.5 rounded-control py-1 pr-2 text-sm outline-none transition-colors duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    guide: "pointer-events-none absolute w-px",
    chevron: "flex size-4 shrink-0 items-center justify-center",
    check: "shrink-0",
    icon: "shrink-0",
    name: "min-w-0 flex-1 shrink-[2] truncate",
    rename: "lp-entry w-full min-w-0 rounded-sm border bg-surface-soft px-1 text-sm text-ink outline-none",
    renameError: "min-w-0 max-w-[55%] shrink truncate text-xs text-danger",
    count: "tabular-nums",
    meta: "min-w-0 shrink truncate text-xs text-muted",
    modified: "shrink-0 text-xs tabular-nums text-muted/80",
    size: "w-16 shrink-0 text-right text-xs tabular-nums text-muted",
    branch: "relative flex min-w-0 flex-col overflow-hidden [&:hover:not(:has([data-branch]:hover))>[data-guide]]:bg-line-strong",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
// Template:
// The treeitem is the row, the element that takes focus: a reader hears
// the focused row as a tree item with its state, and its name is the row's
// own text, not its folder's content. Its level is stated on it, so the
// list item is only layout.
// (Here, not as an HTML comment at the template's root: in dev that makes the root a fragment, so $el,
// a parent's v-hint and attribute fallthrough miss the element.)
</script>

<template>
  <li
    role="none"
    :class="rootClass"
    data-lp-file-tree-node
    data-part="root"
    v-bind="rest"
  >
    <!-- Passthrough when the node has no menu, so the row keeps the native one.
         Headed by the entry's own name and icon: in a column of look-alike
         rows the menu says which file the right click caught. -->
    <component
      :is="menus === false ? NoMenu : LpContextMenu"
      :items="node.menu ?? []"
      :title="node.name"
      :title-icon="icon"
    >
      <!-- The ring is drawn inset, like LpTable's rows: a row spans the full
           width of the branch, and a branch clips its overflow to animate its
           height, so an outset ring loses its left and right edge. -->
      <div
        ref="rowEl"
        role="treeitem"
        :aria-level="depth + 1"
        :aria-selected="isSelected"
        :aria-expanded="canExpand ? isOpen : undefined"
        :aria-disabled="node.disabled || undefined"
        :aria-setsize="flat ? setSize : undefined"
        :aria-posinset="flat ? posInSet : undefined"
        :data-node-id="node.id"
        :tabindex="isFocused ? 0 : -1"
        :draggable="movable && !node.disabled && !isRenaming ? 'true' : undefined"
        :data-drop-target="dropTargetId === node.id ? '' : undefined"
        :data-paint-key="checkable || multiple ? node.id : undefined"
        data-part="row"
        :class="[
          ui.row,
          node.disabled
            ? 'cursor-not-allowed text-muted/50'
            : paintsOwnPick
              ? 'bg-brand-soft text-ink'
              : isSelected
                ? 'text-ink'
                : 'text-muted hover:bg-surface-soft hover:text-ink',
          dropTargetId === node.id ? 'ring-2 ring-inset ring-brand' : '',
          // Files from the desktop: the tree marks the folder they would land
          // in by this attribute, set on the element itself, so the mark moving
          // from row to row renders no row again.
          'data-[file-drop]:bg-brand-soft data-[file-drop]:text-ink data-[file-drop]:ring-2 data-[file-drop]:ring-inset data-[file-drop]:ring-brand',
        ]"
        :style="{ paddingLeft: `${depth * indent + ROW_INSET}px` }"
        @click.stop="onActivate"
        @pointerdown="multiple && !node.disabled && emit('paint-press', node, $event, 'row')"
        @dragstart="onMoveStart"
        @dragover="emit('move-over', node, $event)"
        @dragleave="emit('move-leave', node)"
        @drop.prevent="emit('move-drop', node)"
        @dragend="emit('move-end')"
      >
        <!-- Flat rows have no branch to hang a guide on: each draws its own
             stretch of every ancestor's guide, and the stretches meet. -->
        <template v-if="flat">
          <span
            v-for="level in depth"
            :key="level"
            aria-hidden="true"
            data-guide
            data-part="guide"
            :class="[ui.guide, 'inset-y-0 bg-line']"
            :style="{ left: `${guideX(level - 1)}px` }"
          />
        </template>
        <!-- Chevron sits in a fixed-width slot so names line up whether or not
             the row can expand. Leaves get the same gutter, left empty.

             It is its own hit target, like the checkbox: opening a folder to
             see what is in it is a different intent from selecting it, and on
             a tree that drives a details pane the two must not be the same
             click. The row as a whole still does both. -->
        <span
          data-part="chevron"
          :class="[ui.chevron, canExpand ? 'cursor-pointer rounded-sm hover:bg-line' : '']"
          @click.stop="canExpand && !node.disabled ? emit('toggle', node) : undefined"
        >
          <!-- At once, since it takes the chevron's place; silent, since a
               "Loading…" inside the row would become part of its name. -->
          <LpLoader
            v-if="isLoading"
            size="inline"
            :delay="0"
            aria-hidden="true"
            class="text-[13px] text-muted"
          />
          <LpIcon
            v-else-if="canExpand"
            name="lucide:chevron-right"
            :size="14"
            class="text-muted transition-transform duration-[var(--duration-fast)]"
            :class="isOpen ? 'rotate-90' : ''"
          />
        </span>

        <!-- Checkbox is its own hit target: ticking a folder must not also
             expand it (and vice versa), so the click stops here. Not a Tab
             stop: the tree is one, and Space ticks the focused row. -->
        <LpCheckbox
          v-if="checkable"
          :model-value="checkState === 'checked'"
          :indeterminate="checkState === 'indeterminate'"
          :disabled="node.disabled"
          :class="ui.check"
          data-part="check"
          tabindex="-1"
          :aria-label="node.name"
          @click.stop
          @pointerdown.stop="!node.disabled && emit('paint-press', node, $event, 'tick')"
          @update:model-value="emit('check', node, $event)"
        />

        <LpIcon
          v-if="icon"
          :name="icon"
          :size="iconSize"
          data-part="icon"
          :class="[ui.icon, node.disabled ? '' : isDir ? 'text-brand' : 'text-muted']"
        />

        <span :class="ui.name" data-part="name">
          <input
            v-if="isRenaming"
            ref="renameField"
            data-part="rename"
            :class="[ui.rename, renameError ? 'border-danger' : 'border-line-strong']"
            :value="renameValue"
            :aria-label="renameLabel"
            :aria-invalid="!!renameError || undefined"
            :aria-describedby="renameError ? renameErrorId : undefined"
            @click.stop
            @keydown="onRenameKey"
            @input="emit('rename-input', ($event.target as HTMLInputElement).value)"
            @blur="emit('rename-commit', true)"
          >
          <RowLabel v-else-if="rowSlot" :render="rowSlot" :node="node" :depth="depth" :expanded="isOpen" :selected="isSelected" />
          <template v-else>{{ node.name }}</template>
        </span>
        <Transition
          enter-active-class="transition-opacity duration-(--duration-fast) motion-reduce:transition-none"
          leave-active-class="transition-opacity duration-(--duration-fast) motion-reduce:transition-none"
          enter-from-class="opacity-0"
          leave-to-class="opacity-0"
        >
          <span v-if="isRenaming && renameError" :id="renameErrorId" role="alert" :class="ui.renameError" data-part="renameError" :title="renameError">
            <LpRollingText :value="renameError" align="start" />
          </span>
        </Transition>

        <!-- Partial-selection counter: says outright how much of the folder is
             ticked, which a half-state checkbox alone doesn't convey. -->
        <LpBadge v-if="countLabel" tone="brand" size="sm" :class="ui.count" data-part="count">{{ countLabel }}</LpBadge>

        <!-- Metadata columns: tabular figures so sizes line up down the tree.
             `meta` is free text, so it truncates rather than pushing the size
             column off the row. -->
        <span v-if="node.meta" :class="ui.meta" data-part="meta">
          {{ node.meta }}
        </span>
        <span
          v-if="modifiedLabel"
          :class="ui.modified"
          data-part="modified"
        >
          {{ modifiedLabel }}
        </span>
        <span
          v-if="sizeLabel"
          :class="ui.size"
          data-part="size"
        >
          {{ sizeLabel }}
        </span>
      </div>
    </component>

    <!-- The branch folds open and shut (LpCollapse); a toggle mid-way reverses
         from where it is. Rows inside stagger themselves in. -->
    <LpCollapse v-if="!flat && isDir" :open="isOpen && hasChildren" @closed="foldedAway">
      <!-- The guide hangs under this folder's chevron for the branch's length.
           It brightens for the branch holding the selection, and for the
           innermost branch under the pointer (not every one around it). -->
      <ul
        role="group"
        data-branch
        :class="ui.branch"
        data-part="branch"
      >
        <span
          aria-hidden="true"
          data-guide
          :data-active="activeBranchId === node.id ? '' : undefined"
          data-part="guide"
          :class="[ui.guide, 'bottom-1.5 top-0 z-[1] transition-colors duration-[var(--duration-fast)] motion-reduce:transition-none', activeBranchId === node.id ? 'bg-line-strong' : 'bg-line']"
          :style="{ left: `${guideX(depth)}px` }"
        />
        <LpFileTreeNode
          v-for="child in shownChildren"
          :key="child.id"
          v-memo="drawnFrom(child)"
          :style="staggered.get(child.id)"
          :class="staggered.has(child.id) ? 'animate-[tree-row-in_var(--duration-medium)_var(--ease-emphasized)_both] [animation-delay:var(--row-delay)] motion-reduce:animate-none' : ''"
          :node="child"
          :depth="depth + 1"
          :indent="indent"
          :menus="menus"
          :active-branch-id="activeBranchId"
          :expanded="expanded"
          :loading="loading"
          :selected-id="selectedId"
          :focused-id="focusedId"
          :sort="sort"
          :icon-size="iconSize"
          :type-icons="typeIcons"
          :checkable="checkable"
          :checked="checked"
          :stats="stats"
          :show-size="showSize"
          :show-modified="showModified"
          :selected-ids="selectedIds"
          :multiple="multiple"
          :movable="movable"
          :drop-target-id="dropTargetId"
          :renaming-id="renamingId"
          :rename-value="renameValue"
          :rename-error="renameError"
          :rename-label="renameLabel"
          :ui="props.ui"
          :row-slot="rowSlot"
          @select="emit('select', $event)"
          @toggle="emit('toggle', $event)"
          @focus="emit('focus', $event)"
          @check="(n, v) => emit('check', n, v)"
          @pick="(n, mode) => emit('pick', n, mode)"
          @move-start="(n, e) => emit('move-start', n, e)"
          @move-over="(n, e) => emit('move-over', n, e)"
          @move-leave="emit('move-leave', $event)"
          @move-drop="emit('move-drop', $event)"
          @move-end="emit('move-end')"
          @rename-input="emit('rename-input', $event)"
          @rename-commit="emit('rename-commit', $event)"
          @rename-cancel="emit('rename-cancel')"
          @paint-press="(n, e, on) => emit('paint-press', n, e, on)"
        />
      </ul>
    </LpCollapse>
  </li>
</template>
