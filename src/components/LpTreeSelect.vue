<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** A node of LpTreeSelect. */
export interface TreeSelectNode {
  value: string
  label: string
  icon?: string
  children?: TreeSelectNode[]
  disabled?: boolean
  /** More words the search finds it by, never shown (as on LpSelect's options). */
  keywords?: readonly string[]
}

/** Wording of LpTreeSelect. */
export type TreeSelectLabels = {
  placeholder: string
  search: string
  empty: string
  /** With `multiple`, the trigger's text: `{count}` picked. */
  selected: string
  /** A branch's right-click menu. */
  expandAll: string
  collapseAll: string
}

/** The tree select's parts, for its `ui` prop, `lpConfig({ ui: { treeSelect } })` and `[data-part]` CSS. */
export type TreeSelectPart = "root" | "trigger" | "value" | "chevron" | "panel" | "body" | "tree"
</script>

<script setup lang="ts">
/*
 * A pick from a tree: a permission node, a region then its node, a category
 * path, a folder. The list is an LpFileTree under the field, opening where
 * the current pick is.
 *
 *   <LpTreeSelect v-model="node" :items="regions" />
 *   <LpTreeSelect v-model="perms" :items="permissionTree" multiple />
 *
 * - The trigger shows the pick as its path ("Europe › Frankfurt"); with
 *   `multiple` the count. `branches` lets a node with children be picked too
 *   (off: only leaves are choosable, a branch just opens).
 * - Enter, Space, ↓ or ↑ on the trigger open the list. Typing in the search
 *   box filters to matching nodes and the way to them; ↓ steps into the tree.
 * - The tree's keyboard (LpFileTree's): ↑ ↓ move, → opens or goes in, ← closes
 *   or goes up, Home End jump, Enter picks (Space too, or ticks with
 *   `multiple`), Shift+F10 opens a branch's menu, Escape closes the list and
 *   Tab moves on from the field.
 * - A branch's right-click menu expands or collapses everything under it.
 *
 * `multiple` uses the tree's checkboxes, which cascade: ticking a branch ticks
 * what is under it, and a branch reads ticked while all of it is. The model
 * keeps, in tree order:
 * - `branches` off: the ticked leaves only. A branch is a way to tick its
 *   leaves at once, never a value.
 * - `branches` on: the ticked leaves and every fully ticked branch. A branch
 *   in the model stands for all of it, so it shows with its leaves ticked.
 */
import { computed, nextTick, ref, useId, watch } from "vue"
import { mergeDescribedBy, useOwnField } from "../composables/useField"
import FieldWrapper from "./FieldWrapper.vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { ancestorIds, subtreeIds, type FileNode } from "./fileTree"
import LpFileTree from "./LpFileTree.vue"
import LpIcon from "./LpIcon.vue"
import LpPopover from "./LpPopover.vue"

const props = withDefaults(
  defineProps<{
    items: TreeSelectNode[]
    multiple?: boolean
    /** Nodes with children can be picked as well as opened. */
    branches?: boolean
    searchable?: boolean
    disabled?: boolean
    /** A message under the field, as on LpInput (what `form.field()` hands it). */
    error?: string
    /** Marks it invalid without a message of its own (what `form.field()` hands it beside `error`). */
    invalid?: boolean
    labels?: Partial<TreeSelectLabels>
    /**
     * Class overrides per part: root, trigger (the field button), value (its text),
     * chevron, panel (the popover), body (the box the tree scrolls in), tree (the LpFileTree).
     */
    ui?: UiOverrides<TreeSelectPart>
  }>(),
  { ui: undefined, multiple: false, branches: false, searchable: true, disabled: false },
)
const model = defineModel<string | string[] | undefined>()
const labels = useLabels<TreeSelectLabels>(
  "treeSelect",
  { placeholder: "Select…", search: "Search…", empty: "Nothing found", selected: "{count} selected", expandAll: "Expand all", collapseAll: "Collapse all" },
  () => props.labels,
)

const tree = ref<InstanceType<typeof LpFileTree> | null>(null)

/* The items as the tree's nodes (a branch carries its menu), and each one by value. */
const mapped = computed(() => {
  const byValue = new Map<string, { item: TreeSelectNode; node: FileNode }>()
  const map = (items: TreeSelectNode[]): FileNode[] =>
    items.map((item) => {
      const branch = !!item.children?.length
      const node: FileNode = {
        id: item.value,
        name: item.label,
        kind: branch ? "dir" : "file",
        icon: item.icon,
        disabled: item.disabled,
        keywords: item.keywords,
        children: branch ? map(item.children!) : undefined,
        menu: branch
          ? [
              { label: labels.value.expandAll, icon: "lucide:chevrons-up-down", onSelect: () => tree.value?.expandAll(item.value) },
              { label: labels.value.collapseAll, icon: "lucide:chevrons-down-up", onSelect: () => tree.value?.collapseAll(item.value) },
            ]
          : undefined,
      }
      byValue.set(item.value, { item, node })
      return node
    })
  return { nodes: map(props.items), byValue }
})

const picked = computed(() => (Array.isArray(model.value) ? model.value : model.value ? [model.value] : []))
const triggerText = computed(() => {
  if (props.multiple) return picked.value.length ? labels.value.selected.replace("{count}", String(picked.value.length)) : ""
  const value = typeof model.value === "string" ? model.value : undefined
  if (!value || !mapped.value.byValue.has(value)) return ""
  return [...ancestorIds(mapped.value.nodes, value), value].map((v) => mapped.value.byValue.get(v)!.item.label).join(" › ")
})

const isBranch = (value: string) => mapped.value.byValue.get(value)?.node.kind === "dir"
const choosable = (value: string) => {
  const hit = mapped.value.byValue.get(value)
  return !!hit && !hit.item.disabled && (props.branches || hit.node.kind !== "dir")
}

/* `multiple`: the ticks the tree shows. A branch in the model stands for all of it. */
const checked = computed(() =>
  props.multiple
    ? picked.value.flatMap((v) => {
        const hit = mapped.value.byValue.get(v)
        if (!hit) return [v]
        return hit.node.kind === "dir" ? subtreeIds(hit.node).filter((id) => !mapped.value.byValue.get(id)?.item.disabled) : [v]
      })
    : undefined,
)
function onChecked(ids: string[]) {
  const set = new Set(ids)
  model.value = [...mapped.value.byValue.keys()].filter((v) => set.has(v) && (props.branches || !isBranch(v)))
}

const open = ref(false)
const query = ref("")
const expanded = ref<string[]>([])
const trigger = ref<HTMLButtonElement | null>(null)

/* Opening clears the search, opens the way to every pick and focuses the first. */
watch(open, (now) => {
  if (!now) return
  query.value = ""
  const next = new Set(expanded.value)
  for (const v of picked.value) ancestorIds(mapped.value.nodes, v).forEach((id) => next.add(id))
  expanded.value = [...next]
})
function onOpenFocus(event: Event) {
  // The tree, not the search box above it: the box is a Shift+Tab away.
  event.preventDefault()
  const first = [...mapped.value.byValue.keys()].find((v) => picked.value.includes(v))
  void nextTick(() => tree.value?.focus(first))
}

/* ↓ or ↑ on the closed trigger opens it, as LpSelect's does. */
function onTriggerKey(event: KeyboardEvent) {
  if (open.value || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return
  event.preventDefault()
  open.value = true
}

/*
 * Tab past the tree (or Shift+Tab before the search box) leaves from the
 * trigger, so the browser goes on to the field's neighbour, not the end of
 * the page where the panel is portalled. The panel then must not pull focus
 * back to the trigger as it closes.
 */
let leftByTab = false
function onPanelKey(event: KeyboardEvent) {
  if (event.key !== "Tab") return
  const target = event.target as HTMLElement
  const inTree = !!target.closest('[role="tree"]')
  const leaving = event.shiftKey ? !inTree || !props.searchable : inTree
  if (!leaving) return
  leftByTab = true
  open.value = false
  trigger.value?.focus({ preventScroll: true })
}
function onCloseFocus(event: Event) {
  if (leftByTab) event.preventDefault()
  leftByTab = false
}

/* The tree picked a row: Enter, Space (single) or a click. */
function onSelected(id: string) {
  if (props.multiple) return
  // The current pick again: the tree reads it as "clear", the field as "keep it".
  if (!id) {
    open.value = false
    return
  }
  if (!choosable(id)) return // a branch only opens
  model.value = id
  open.value = false
}
function onSelect(node: FileNode) {
  if (props.multiple && choosable(node.id)) tree.value?.check(node.id)
}

/* Inside LpFormField: named by its label plus the pick, its error linked, the tree named too. */
const { field, wrapper, ownAttrs } = useOwnField(() => ({ invalid: props.invalid, error: props.error, disabled: props.disabled }))
const valueId = `${useId()}-value`
const ui = useUi<TreeSelectPart>(
  "treeSelect",
  () => ({
    root: "w-full",
    trigger:
      "flex h-(--size-control-md) w-full items-center gap-2 rounded-control border bg-surface-soft px-3 text-start text-sm text-ink outline-none lp-state-size focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55",
    value: "min-w-0 flex-1 truncate",
    chevron: "shrink-0 text-muted transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)]",
    panel: "w-(--reka-popover-trigger-width) min-w-56 p-0",
    body: "flex max-h-80 flex-col p-1 [&>*]:min-h-0",
    tree: "",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root, () => ownAttrs())
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <div :class="rootClass" data-lp-tree-select data-part="root">
    <LpPopover
      v-model:open="open"
      align="start"
      :panel-class="ui.panel"
      @open-auto-focus="onOpenFocus"
      @close-auto-focus="onCloseFocus"
    >
      <template #trigger>
        <button
          ref="trigger"
          v-bind="rest"
          type="button"
          :id="field.id"
          :disabled="field.disabled"
          :class="[ui.trigger, field.invalid ? 'border-danger' : 'border-line']"
          data-part="trigger"
          aria-haspopup="tree"
          :aria-labelledby="field.labelId ? `${field.labelId} ${valueId}` : undefined"
          :aria-invalid="field.invalid || undefined"
          :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
          @keydown="onTriggerKey"
        >
          <span :id="valueId" :class="[ui.value, triggerText ? '' : 'text-muted']" data-part="value">{{ triggerText || labels.placeholder }}</span>
          <LpIcon name="lucide:chevron-down" :size="16" :class="[ui.chevron, open ? 'rotate-180' : '']" data-part="chevron" />
        </button>
      </template>
      <!-- The tree fills the box and scrolls inside it; its root must be allowed to shrink to it. -->
      <div :class="ui.body" data-part="body" @keydown="onPanelKey">
        <LpFileTree
          ref="tree"
          :class="ui.tree"
          data-part="tree"
          v-model:expanded="expanded"
          v-model:query="query"
          :nodes="mapped.nodes"
          :selected="multiple ? undefined : (model as string | undefined)"
          :checkable="multiple"
          :checked="checked"
          :searchable="searchable"
          :sort="false"
          :type-icons="false"
          :icon-size="14"
          :empty-label="labels.empty"
          empty-description=""
          :labels="{ search: labels.search, noMatches: labels.empty }"
          :aria-labelledby="field.labelId || undefined"
          :aria-label="field.labelId ? undefined : (rest['aria-label'] as string | undefined)"
          @update:selected="onSelected"
          @select="onSelect"
          @update:checked="onChecked"
        />
      </div>
    </LpPopover>
  </div>
  </FieldWrapper>
</template>
