<script setup lang="ts">
/* One key/value of LpJsonView, recursing into objects and arrays. */
import { forwardContextMenu } from "../composables/menuRoot"
import { computed, inject, ref, watch, type Ref } from "vue"
import LpCollapse from "./LpCollapse.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import type { JsonViewLabels } from "./LpJsonView.vue"

defineOptions({ name: "JsonNode" })
const props = defineProps<{
  name?: string | number
  value: unknown
  path: string
  depth: number
  expandDepth: number
  countLabel: (value: unknown[] | object) => string
  labels: JsonViewLabels
  /** The objects above this one, to stop at a value that contains itself. */
  ancestors?: object[]
}>()
const emit = defineEmits<{ (e: "copy", path: string): void; (e: "copyValue", value: unknown): void; (e: "fold", path: string, open: boolean): void }>()

const isArray = computed(() => Array.isArray(props.value))
/* A back-reference (a node's `parent`, a store holding itself) would recurse forever once opened. */
const circular = computed(() => typeof props.value === "object" && props.value !== null && !!props.ancestors?.includes(props.value))
const isBranch = computed(() => props.value !== null && typeof props.value === "object" && !circular.value)
const lineage = computed(() => (isBranch.value ? [...(props.ancestors ?? []), props.value as object] : []))
const entries = computed(() =>
  isArray.value ? (props.value as unknown[]).map((v, i) => [i, v] as const) : Object.entries(props.value as object),
)
/* A fold from an ancestor's (or this node's) menu reaches every node under it,
   including the ones it brings into being by opening their parents. */
const fold = inject<Ref<{ path: string; open: boolean; n: number }> | null>("lp-json-fold", null)
const under = (f: { path: string }) => f.path === "" || props.path === f.path || props.path.startsWith(`${f.path}.`) || props.path.startsWith(`${f.path}[`)
const lastFold = fold?.value
const open = ref(lastFold && lastFold.n > 0 && under(lastFold) ? lastFold.open : props.depth < props.expandDepth)
watch(
  () => fold?.value.n,
  () => {
    const f = fold?.value
    if (f && isBranch.value && under(f)) open.value = f.open
  },
)
const menu = computed<ContextMenuItemDef[]>(() => [
  { label: props.labels.copyPath, icon: "lucide:route", onSelect: () => emit("copy", props.path) },
  { label: props.labels.copyValue, icon: "lucide:copy", onSelect: () => emit("copyValue", props.value) },
  ...(isBranch.value
    ? [
        { label: props.labels.expandAll, icon: "lucide:chevrons-up-down", separatorBefore: true, onSelect: () => emit("fold", props.path, true) },
        { label: props.labels.collapseAll, icon: "lucide:chevrons-down-up", onSelect: () => emit("fold", props.path, false) },
      ]
    : []),
])
const childPath = (key: string | number) =>
  typeof key === "number" ? `${props.path}[${key}]` : /^[A-Za-z_$][\w$]*$/.test(key) ? `${props.path}${props.path ? "." : ""}${key}` : `${props.path}[${JSON.stringify(key)}]`

const tone = computed(() => {
  const v = props.value
  if (typeof v === "string") return "text-action"
  if (typeof v === "number") return "text-brand"
  if (typeof v === "boolean") return "text-accent"
  return "text-muted"
})
const literal = computed(() => (circular.value ? "[Circular]" : typeof props.value === "string" ? JSON.stringify(props.value) : String(props.value)))
</script>

<template>
  <li
    role="treeitem"
    tabindex="-1"
    :aria-expanded="isBranch ? (open ? 'true' : 'false') : undefined"
    :aria-level="depth + 1"
    class="group/json list-none rounded-inner outline-none focus-visible:[&>div:first-of-type]:ring-2 focus-visible:[&>div:first-of-type]:ring-inset focus-visible:[&>div:first-of-type]:ring-ring"
    :data-path="path"
    @contextmenu="forwardContextMenu"
  >
    <LpContextMenu :items="menu" :title="path || '$'">
    <div class="flex min-h-6 items-center gap-1 rounded-inner pe-1 transition-colors duration-[var(--duration-fast)] hover:bg-ink/[0.04]">
      <button
        v-if="isBranch"
        type="button"
        tabindex="-1"
        class="grid size-4 shrink-0 place-items-center text-muted"
        aria-hidden="true"
        data-json-toggle
        @click="open = !open"
      >
        <LpIcon name="lucide:chevron-right" :size="12" class="transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] rtl:-scale-x-100" :class="open ? 'rotate-90' : ''" />
      </button>
      <span v-else class="w-4 shrink-0" />
      <span v-if="name !== undefined" class="shrink-0 cursor-default" :class="typeof name === 'number' ? 'text-muted' : 'text-ink'" @click="isBranch && (open = !open)">{{ typeof name === "number" ? name : `"${name}"` }}<span class="text-muted">:</span></span>
      <template v-if="isBranch">
        <span class="text-muted">{{ isArray ? "[" : "{" }}</span>
        <span v-if="!open" class="text-muted">… {{ isArray ? "]" : "}" }} <span class="text-[10px]">{{ countLabel(value as object) }}</span></span>
      </template>
      <span v-else class="min-w-0 break-all" :class="tone">{{ literal }}</span>
      <!-- Not a Tab stop: the tree is one; from the keyboard Ctrl+C on the node or its menu copy. Shown on the focused node too. -->
      <button
        type="button"
        tabindex="-1"
        class="ms-auto grid size-5 shrink-0 place-items-center rounded-inner text-muted opacity-0 outline-none transition-opacity hover:text-ink group-hover/json:opacity-100 [li:focus-visible>div>&]:opacity-100"
        :aria-label="`${labels.copyPath}: ${path || '$'}`"
        :title="path || '$'"
        @click.stop="emit('copy', path)"
      >
        <LpIcon name="lucide:copy" :size="11" />
      </button>
    </div>
    </LpContextMenu>
    <!-- Folds open and shut by its height, so the lines below slide rather than jump. -->
    <LpCollapse v-if="isBranch" :open="open" fade>
    <ul role="group" class="ms-2 border-s border-line ps-2">
      <JsonNode
        v-for="[key, child] in entries"
        :key="key"
        :name="key"
        :value="child"
        :path="childPath(key)"
        :depth="depth + 1"
        :expand-depth="expandDepth"
        :count-label="countLabel"
        :labels="labels"
        :ancestors="lineage"
        @copy="emit('copy', $event)"
        @copy-value="emit('copyValue', $event)"
        @fold="(p, o) => emit('fold', p, o)"
      />
    </ul>
    <div class="ms-3 text-muted" aria-hidden="true">{{ isArray ? "]" : "}" }}</div>
    </LpCollapse>
  </li>
</template>
