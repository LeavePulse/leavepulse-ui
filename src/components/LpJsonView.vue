<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpJsonView. `{n}` is a count. */
export type JsonViewLabels = {
  items: string
  keys: string
  copyPath: string
  copied: string
  invalid: string
  /** A value's right-click menu. */
  copyValue: string
  expandAll: string
  collapseAll: string
}
</script>

<script setup lang="ts">
/*
 * A JSON value as a tree to read: an API reply, a player's data, a webhook's
 * body, a config. Objects and arrays fold; each value's path copies with one
 * click ("players[3].inventory").
 *
 *   <LpJsonView :value="payload" :expand-depth="2" />
 *   <LpJsonView :text="rawBody" />            parses a string; says so when it is not JSON
 *
 * - Strings, numbers, booleans and null in their own colours; folded nodes
 *   show how many items or keys they hold.
 * - A tree to a screen reader (treeitems with aria-expanded); copy buttons
 *   are named by the path they copy.
 * - The keyboard walks it as a tree: ↑ ↓ move, → opens or goes in, ← closes
 *   or goes up, Enter or Space toggles, Home End jump.
 * - A value that contains itself shows as [Circular] instead of recursing.
 * - A branch folds open with its children rising in. A value's right-click
 *   menu copies its path or its value, and opens or shuts everything under it.
 */
import LpLiveRegion from "./LpLiveRegion.vue"
import { useAnnounce } from "../composables/useAnnounce"
import { computed, onMounted, provide, ref } from "vue"
import { useClipboard } from "../composables/useClipboard"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import JsonNode from "./JsonNode.vue"

const props = withDefaults(
  defineProps<{
    value?: unknown
    /** JSON text instead of a value. */
    text?: string
    /** Levels open at first. */
    expandDepth?: number
    labels?: Partial<JsonViewLabels>
  }>(),
  { expandDepth: 1 },
)
const emit = defineEmits<{ (e: "copy", path: string): void }>()
const labels = useLabels<JsonViewLabels>(
  "jsonView",
  { items: "{n} items", keys: "{n} keys", copyPath: "Copy path", copied: "Copied {path}", invalid: "Not valid JSON: {error}", copyValue: "Copy value", expandAll: "Expand all", collapseAll: "Collapse all" },
  () => props.labels,
)

const parsed = computed<{ ok: true; value: unknown } | { ok: false; error: string }>(() => {
  if (props.text === undefined) return { ok: true, value: props.value }
  try {
    return { ok: true, value: JSON.parse(props.text) }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
})
const count = (v: unknown[] | object) =>
  Array.isArray(v) ? labels.value.items.replace("{n}", String(v.length)) : labels.value.keys.replace("{n}", String(Object.keys(v).length))

/* "Expand all" / "Collapse all" from a node's menu: every node under `path` follows. */
const fold = ref<{ path: string; open: boolean; n: number }>({ path: "", open: true, n: 0 })
provide("lp-json-fold", fold)
function foldUnder(path: string, open: boolean) {
  fold.value = { path, open, n: fold.value.n + 1 }
}

const clipboard = useClipboard()
const status = useAnnounce()
async function copyValue(value: unknown) {
  await clipboard.copy(JSON.stringify(value, null, 2) ?? String(value))
}
async function copy(path: string) {
  const p = path || "$"
  // Said, and reported, only when it reached the clipboard.
  if (!(await clipboard.copy(p))) return
  status.say(labels.value.copied.replace("{path}", p))
  emit("copy", p)
}

/* ── keyboard: one tab stop, arrows walk the visible items ── */
const tree = ref<HTMLElement | null>(null)
const items = () => [...(tree.value?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? [])].filter((el) => el.offsetParent !== null)
function focusItem(el: HTMLElement | undefined) {
  if (!el) return
  for (const other of items()) other.tabIndex = other === el ? 0 : -1
  el.focus()
}
const toggleOf = (el: HTMLElement) => el.querySelector<HTMLElement>(":scope > div [data-json-toggle], :scope > div > [data-json-toggle]")
function onTreeKeydown(event: KeyboardEvent) {
  const list = items()
  const at = list.indexOf(event.target as HTMLElement)
  if (at < 0) return
  const el = list[at]!
  const expanded = el.getAttribute("aria-expanded")
  // Ctrl/⌘+C on a node copies its path (the row's copy button is not a Tab stop of its own).
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c" && !el.ownerDocument.getSelection()?.toString()) {
    event.preventDefault()
    void copy(el.dataset.path ?? "")
    return
  }
  switch (event.key) {
    case "ArrowDown":
      focusItem(list[at + 1])
      break
    case "ArrowUp":
      focusItem(list[at - 1])
      break
    case "Home":
      focusItem(list[0])
      break
    case "End":
      focusItem(list[list.length - 1])
      break
    case "ArrowRight":
      if (expanded === "false") toggleOf(el)?.click()
      else if (expanded === "true") focusItem(list[at + 1])
      break
    case "ArrowLeft":
      if (expanded === "true") toggleOf(el)?.click()
      else focusItem(el.parentElement?.closest<HTMLElement>('[role="treeitem"]') ?? undefined)
      break
    case "Enter":
    case " ":
      toggleOf(el)?.click()
      break
    default:
      return
  }
  event.preventDefault()
}
onMounted(() => {
  const first = items()[0]
  if (first) first.tabIndex = 0
})

const { class: rootClass, attrs: rest } = useMergedAttrs(() => "overflow-auto rounded-card border border-line bg-surface-soft p-2 font-mono text-xs leading-6")
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-json-view>
    <p v-if="!parsed.ok" class="m-0 px-1 text-danger">{{ labels.invalid.replace("{error}", parsed.error) }}</p>
    <ul v-else ref="tree" role="tree" class="m-0 p-0" @keydown="onTreeKeydown">
      <JsonNode :value="parsed.value" path="" :depth="0" :expand-depth="expandDepth" :count-label="count" :labels="labels" @copy="copy" @copy-value="copyValue" @fold="foldUnder" />
    </ul>
    <LpLiveRegion :text="status.text" />
  </div>
</template>
