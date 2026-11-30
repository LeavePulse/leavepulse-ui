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
 * - A branch folds open with its children rising in. A value's right-click
 *   menu copies its path or its value, and opens or shuts everything under it.
 */
import { computed, provide, ref } from "vue"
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
const status = ref("")
async function copyValue(value: unknown) {
  await clipboard.copy(JSON.stringify(value, null, 2) ?? String(value))
}
async function copy(path: string) {
  const p = path || "$"
  await clipboard.copy(p)
  status.value = labels.value.copied.replace("{path}", p)
  emit("copy", p)
}

const { class: rootClass, attrs: rest } = useMergedAttrs(() => "overflow-auto rounded-card border border-line bg-surface-soft p-2 font-mono text-xs leading-6")
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-json-view>
    <p v-if="!parsed.ok" class="m-0 px-1 text-danger">{{ labels.invalid.replace("{error}", parsed.error) }}</p>
    <ul v-else role="tree" class="m-0 p-0">
      <JsonNode :value="parsed.value" path="" :depth="0" :expand-depth="expandDepth" :count-label="count" :labels="labels" @copy="copy" @copy-value="copyValue" @fold="foldUnder" />
    </ul>
    <p class="sr-only" role="status" aria-live="polite">{{ status }}</p>
  </div>
</template>
