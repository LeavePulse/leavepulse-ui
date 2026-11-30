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
</script>

<script setup lang="ts">
/*
 * A pick from a tree: a permission node, a region then its node, a category
 * path, a folder. The list is a tree under the field, opening where the
 * current pick is.
 *
 *   <LpTreeSelect v-model="node" :items="regions" />
 *   <LpTreeSelect v-model="perms" :items="permissionTree" multiple />
 *
 * - The trigger shows the pick as its path ("Europe › Frankfurt"); with
 *   `multiple` the count. `branches` lets a node with children be picked too
 *   (off: only leaves are choosable, a branch just opens).
 * - Typing in the search box filters to matching nodes and the way to them.
 * - A tree to the keyboard: ↑ ↓ move, → opens or goes in, ← closes or goes
 *   up, Enter or Space picks, Home End jump, Escape closes the list.
 * - Opening a branch slides its children in; a branch's right-click menu
 *   expands or collapses everything under it.
 */
import { computed, nextTick, ref, useId, watch } from "vue"
import { mergeDescribedBy, useOwnField } from "../composables/useField"
import FieldWrapper from "./FieldWrapper.vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { rowIn, rowOut } from "../composables/listMotion"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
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
    labels?: Partial<TreeSelectLabels>
  }>(),
  { multiple: false, branches: false, searchable: true, disabled: false },
)
const model = defineModel<string | string[] | undefined>()
const labels = useLabels<TreeSelectLabels>(
  "treeSelect",
  { placeholder: "Select…", search: "Search…", empty: "Nothing found", selected: "{count} selected", expandAll: "Expand all", collapseAll: "Collapse all" },
  () => props.labels,
)

/* Every node with its ancestors, by value. */
const index = computed(() => {
  const map = new Map<string, { node: TreeSelectNode; path: TreeSelectNode[] }>()
  const walk = (nodes: TreeSelectNode[], path: TreeSelectNode[]) => {
    for (const n of nodes) {
      map.set(n.value, { node: n, path })
      if (n.children) walk(n.children, [...path, n])
    }
  }
  walk(props.items, [])
  return map
})
const picked = computed(() => (Array.isArray(model.value) ? model.value : model.value ? [model.value] : []))
const isPicked = (v: string) => picked.value.includes(v)
const triggerText = computed(() => {
  if (props.multiple) return picked.value.length ? labels.value.selected.replace("{count}", String(picked.value.length)) : ""
  const hit = model.value && !Array.isArray(model.value) ? index.value.get(model.value) : undefined
  return hit ? [...hit.path, hit.node].map((n) => n.label).join(" › ") : ""
})

const open = ref(false)
const query = ref("")
const expanded = ref(new Set<string>())
watch(open, (now) => {
  if (!now) return
  query.value = ""
  // Open the way to the current picks.
  const next = new Set(expanded.value)
  for (const v of picked.value) index.value.get(v)?.path.forEach((p) => next.add(p.value))
  expanded.value = next
  void nextTick(() => focusRow(Math.max(0, rows.value.findIndex((r) => isPicked(r.node.value)))))
})

/* What a search keeps: matches and the way to them, all opened. */
const matching = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return null
  const keep = new Set<string>()
  for (const { node, path } of index.value.values()) {
    if (node.label.toLowerCase().includes(q)) {
      keep.add(node.value)
      path.forEach((p) => keep.add(p.value))
    }
  }
  return keep
})

/* The visible rows, flattened in order. */
const rows = computed(() => {
  const out: { node: TreeSelectNode; level: number; parent?: string; open: boolean; hasChildren: boolean }[] = []
  const walk = (nodes: TreeSelectNode[], level: number, parent?: string) => {
    for (const node of nodes) {
      if (matching.value && !matching.value.has(node.value)) continue
      const hasChildren = !!node.children?.length
      const isOpen = hasChildren && (matching.value ? true : expanded.value.has(node.value))
      out.push({ node, level, parent, open: isOpen, hasChildren })
      if (isOpen) walk(node.children!, level + 1, node.value)
    }
  }
  walk(props.items, 1)
  return out
})

const active = ref(0)
const listGroup = ref<{ $el: HTMLElement } | null>(null)
function focusRow(i: number) {
  active.value = Math.max(0, Math.min(rows.value.length - 1, i))
  void nextTick(() => listGroup.value?.$el.querySelector<HTMLElement>(`[data-row="${active.value}"]`)?.focus())
}
function toggleOpen(value: string, on?: boolean) {
  const next = new Set(expanded.value)
  if (on ?? !next.has(value)) next.add(value)
  else next.delete(value)
  expanded.value = next
}
/* A branch's menu: everything under it open, or shut. */
function subtree(node: TreeSelectNode): string[] {
  return node.children?.length ? [node.value, ...node.children.flatMap(subtree)] : []
}
function setAll(node: TreeSelectNode, on: boolean) {
  const next = new Set(expanded.value)
  for (const v of subtree(node)) on ? next.add(v) : next.delete(v)
  expanded.value = next
}
const rowMenu = (r: { node: TreeSelectNode; hasChildren: boolean }): ContextMenuItemDef[] =>
  r.hasChildren
    ? [
        { label: labels.value.expandAll, icon: "lucide:chevrons-up-down", onSelect: () => setAll(r.node, true) },
        { label: labels.value.collapseAll, icon: "lucide:chevrons-down-up", onSelect: () => setAll(r.node, false) },
      ]
    : []

const choosable = (r: { node: TreeSelectNode; hasChildren: boolean }) => !r.node.disabled && (!r.hasChildren || props.branches)

function choose(i: number) {
  const r = rows.value[i]
  if (!r) return
  if (!choosable(r)) {
    if (r.hasChildren) toggleOpen(r.node.value)
    return
  }
  if (props.multiple) {
    const set = new Set(picked.value)
    if (set.has(r.node.value)) set.delete(r.node.value)
    else set.add(r.node.value)
    model.value = [...index.value.keys()].filter((v) => set.has(v))
  } else {
    model.value = r.node.value
    open.value = false
  }
}

function onKeydown(event: KeyboardEvent) {
  const r = rows.value[active.value]
  const k = event.key
  if (k === "ArrowDown") focusRow(active.value + 1)
  else if (k === "ArrowUp") focusRow(active.value - 1)
  else if (k === "Home") focusRow(0)
  else if (k === "End") focusRow(rows.value.length - 1)
  else if (k === "ArrowRight" && r?.hasChildren) {
    if (!r.open) toggleOpen(r.node.value, true)
    else focusRow(active.value + 1)
  } else if (k === "ArrowLeft" && r) {
    if (r.open && !matching.value) toggleOpen(r.node.value, false)
    else if (r.parent) focusRow(rows.value.findIndex((x) => x.node.value === r.parent))
  } else if (k === "Enter" || k === " ") choose(active.value)
  else return
  event.preventDefault()
}

/* Inside LpFormField: named by its label plus the pick, its error linked, the tree named too. */
const { field, wrapper, ownAttrs } = useOwnField(() => ({ error: props.error, disabled: props.disabled }))
const valueId = `${useId()}-value`
const { class: rootClass, attrs: rest } = useMergedAttrs(() => "w-full", () => ownAttrs())
/* The active row stays on a row that exists when a search or a fold shortens the list. */
watch(rows, (list) => {
  if (active.value > list.length - 1) active.value = Math.max(0, list.length - 1)
})
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <div :class="rootClass" data-lp-tree-select>
    <LpPopover v-model:open="open" align="start" panel-class="w-(--reka-popover-trigger-width) min-w-56 p-0">
      <template #trigger>
        <button
          v-bind="rest"
          type="button"
          :id="field.id"
          :disabled="field.disabled"
          class="flex h-(--size-control-md) w-full items-center gap-2 rounded-control border bg-surface-soft px-3 text-start text-sm text-ink outline-none transition-colors duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55"
          :class="field.invalid ? 'border-danger' : 'border-line'"
          aria-haspopup="tree"
          :aria-labelledby="field.labelId ? `${field.labelId} ${valueId}` : undefined"
          :aria-invalid="field.invalid || undefined"
          :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
        >
          <span :id="valueId" class="min-w-0 flex-1 truncate" :class="triggerText ? '' : 'text-muted'">{{ triggerText || labels.placeholder }}</span>
          <LpIcon name="lucide:chevron-down" :size="16" class="shrink-0 text-muted transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)]" :class="open ? 'rotate-180' : ''" />
        </button>
      </template>
      <div class="flex max-h-80 flex-col">
        <div v-if="searchable" class="border-b border-line p-2">
          <input
            v-model="query"
            type="search"
            :placeholder="labels.search"
            :aria-label="labels.search"
            class="lp-entry h-(--size-control-sm) w-full rounded-md border border-line bg-surface-soft px-2.5 text-sm text-ink outline-none placeholder:text-muted focus:border-brand"
            @keydown.down.prevent="focusRow(0)"
          />
        </div>
        <TransitionGroup
          ref="listGroup"
          tag="ul"
          role="tree"
          :aria-labelledby="field.labelId || undefined"
          :aria-label="field.labelId ? undefined : (rest['aria-label'] as string | undefined)"
          :aria-multiselectable="multiple || undefined"
          class="relative m-0 min-h-0 flex-1 list-none overflow-y-auto p-1"
          :css="false"
          @enter="rowIn"
          @leave="rowOut"
          @keydown="onKeydown"
        >
          <li
            v-for="(r, i) in rows"
            :key="r.node.value"
            role="treeitem"
            :aria-level="r.level"
            :aria-expanded="r.hasChildren ? (r.open ? 'true' : 'false') : undefined"
            :aria-selected="choosable(r) ? (isPicked(r.node.value) ? 'true' : 'false') : undefined"
            :aria-disabled="r.node.disabled || undefined"
            :tabindex="i === active ? 0 : -1"
            :data-row="i"
            class="flex h-8 cursor-pointer items-center gap-1.5 rounded-inner pe-2 text-sm outline-none transition-colors duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none"
            :class="[
              isPicked(r.node.value) ? 'bg-brand-soft text-ink' : 'text-ink hover:bg-ink/[0.05]',
              r.node.disabled ? 'cursor-not-allowed opacity-50' : '',
            ]"
            :style="{ paddingInlineStart: `${(r.level - 1) * 16 + 4}px` }"
            @click="active = i; choose(i)"
          >
            <!-- The row is the group's child itself; the menu is inside it, so the row can be animated. -->
            <LpContextMenu :items="rowMenu(r)" :title="r.node.label">
            <span class="flex h-full min-w-0 flex-1 items-center gap-1.5">
            <span class="grid size-4 shrink-0 place-items-center text-muted" @click.stop="r.hasChildren && toggleOpen(r.node.value)">
              <LpIcon v-if="r.hasChildren" name="lucide:chevron-right" :size="13" class="transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] rtl:-scale-x-100" :class="r.open ? 'rotate-90' : ''" />
            </span>
            <span v-if="multiple && choosable(r)" class="grid size-4 shrink-0 place-items-center rounded-[4px] border transition-colors duration-[var(--duration-fast)]" :class="isPicked(r.node.value) ? 'border-brand bg-brand text-ink-inverse' : 'border-line-strong'" aria-hidden="true">
              <LpIcon v-if="isPicked(r.node.value)" name="lucide:check" :size="11" class="animate-[indicator-in_140ms_var(--ease-emphasized)]" />
            </span>
            <LpIcon v-if="r.node.icon" :name="r.node.icon" :size="14" class="shrink-0 text-muted" />
            <span class="min-w-0 flex-1 truncate">{{ r.node.label }}</span>
            <LpIcon v-if="!multiple && isPicked(r.node.value)" name="lucide:check" :size="14" class="shrink-0 text-brand animate-[indicator-in_140ms_var(--ease-emphasized)]" />
            </span>
            </LpContextMenu>
          </li>
          <li v-if="!rows.length" key="lp-tree-empty" role="none" class="px-3 py-4 text-center text-sm italic text-muted">{{ labels.empty }}</li>
        </TransitionGroup>
      </div>
    </LpPopover>
  </div>
  </FieldWrapper>
</template>
