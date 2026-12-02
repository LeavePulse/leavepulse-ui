<script lang="ts">
/** The inspector's parts, for its `ui` prop, `lpConfig({ ui: { logInspector } })` and `[data-part]` CSS. */
export interface LogInspectorLabels {
  [key: string]: string
  title: string
  filterFields: string
  noFields: string
  expand: string
  collapse: string
}

export type LogInspectorPart = "root" | "filter" | "empty" | "tree" | "row" | "toggle" | "key" | "value" | "stack" | "frame" | "error" | "message"
</script>

<script setup lang="ts">
/*
 * One log entry read closely: a structured payload as a tree, a stack trace with
 * its frames set apart from the error above them. LpLogViewer shows it under
 * the stream for the selected line (`inspector`); on its own it takes the
 * message, or `value` for a payload the app already has parsed.
 */
import { computed, ref, watch } from "vue"
import { LazyMenu, MENU_FOCUS_RING, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { toneLook } from "./tone"
import LpIcon from "./LpIcon.vue"
import LpInput from "./LpInput.vue"
import { useLabels } from "../composables/useLpConfig"
import { useUi, type UiOverrides } from "../composables/useUi"
import { jsonRows, stackLines, structuredPayload } from "./logTools"

const props = withDefaults(defineProps<{
  /** The entry's text. Its JSON, if it holds any, becomes the tree. */
  message?: string
  /** A parsed payload, instead of reading one from `message`. */
  value?: object
  labels?: Partial<LogInspectorLabels>
  /**
   * Classes for the parts: root, filter (the field search), empty, tree (the
   * list), row, toggle (fold button), key, value, stack (the trace's pre),
   * frame (a frame line), error (the line it starts from), message (plain text).
   */
  ui?: UiOverrides<LogInspectorPart>
  /**
   * Right-click menu: Copy message, Copy payload as JSON (when it holds one),
   * Copy stack trace (when it is one), then `menuItems`. Default on; false
   * leaves the browser's own. The trace and the message are Tab stops, so
   * Shift+F10 reaches it.
   */
  menu?: boolean
  /** The app's actions, below the copies. */
  menuItems?: ContextMenuItemDef[]
}>(), { menu: true })

const ui = useUi<LogInspectorPart>(
  "logInspector",
  () => ({
    root: "font-mono text-xs leading-5",
    filter: "mb-2 font-sans",
    empty: "py-1 font-sans text-muted",
    tree: "min-w-0",
    row: "flex items-start gap-1",
    toggle: "mt-0.5 shrink-0 rounded-xs text-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
    key: "shrink-0 text-muted-strong",
    value: "min-w-0 whitespace-pre-wrap break-words",
    stack: "overflow-x-auto",
    frame: "text-muted",
    error: "text-ink",
    message: "whitespace-pre-wrap break-words text-ink",
  }),
  () => props.ui,
)

const text = useLabels<LogInspectorLabels>(
  "logInspector",
  { title: "Log entry", filterFields: "Filter fields", noFields: "No fields match", expand: "Expand {field}", collapse: "Collapse {field}" },
  () => props.labels,
)

const filter = ref("")
const collapsed = ref(new Set<string>())
const payload = computed(() => props.value ?? (props.message ? structuredPayload(props.message) : null))
const rows = computed(() => (payload.value ? jsonRows(payload.value, collapsed.value, filter.value) : []))
const stack = computed(() => (props.message ? stackLines(props.message) : null))

// Another entry is another document: what was folded here means nothing there.
watch(payload, () => {
  collapsed.value = new Set()
})

function toggle(path: string) {
  const next = new Set(collapsed.value)
  if (!next.delete(path)) next.add(path)
  collapsed.value = next
}

const { host, mark } = useReadingMenu({
  yields: false,
  menu: () => props.menu,
  menuItems: () => props.menuItems,
  items: (b) => {
    const t = b.labels.value
    return [
      b.copyItem(props.message ?? "", t.copyMessage),
      ...(payload.value ? [b.copyJsonItem(() => payload.value, t.copyPayload)] : []),
      ...(stack.value ? [b.copyItem(stack.value.map((line) => line.text).join("\n"), t.copyStack)] : []),
    ]
  },
})
const stop = computed(() => (props.menu ? 0 : undefined))

/* A value's colour by its type, in the kit's tones (tone.ts), so a theme recolours them. Strings had a
   `text-success` class that no token stands behind, and showed uncoloured. */
const VALUE_TONE = {
  string: toneLook("success").text,
  number: toneLook("warning").text,
  boolean: toneLook("brand").text,
  null: "text-muted",
  object: "text-muted",
  array: "text-muted",
}
/* Each level of the tree steps in by this much, in rem. */
const INDENT_REM = 1
</script>

<template>
  <section :aria-label="text.title" :class="ui.root" data-part="root" :data-lp-menu-host="mark" data-lp-log-inspector @contextmenu="host.onContextMenu">
    <template v-if="payload">
      <LpInput v-model="filter" type="search" size="sm" icon="lucide:filter" clearable :class="ui.filter" :aria-label="text.filterFields" :placeholder="text.filterFields" />
      <p v-if="!rows.length" :class="ui.empty" data-part="empty">{{ text.noFields }}</p>
      <ul v-else :class="[ui.tree, stop === 0 ? MENU_FOCUS_RING : '']" :tabindex="stop" data-part="tree">
        <li v-for="row in rows" :key="row.path" :class="ui.row" data-part="row" :style="{ paddingLeft: `${row.depth * INDENT_REM}rem` }">
          <button
            v-if="row.expandable"
            type="button"
            :class="ui.toggle"
            data-part="toggle"
            :aria-expanded="!collapsed.has(row.path)"
            :aria-label="(collapsed.has(row.path) ? text.expand : text.collapse).replace('{field}', row.label)"
            @click="toggle(row.path)"
          >
            <LpIcon :name="collapsed.has(row.path) ? 'lucide:chevron-right' : 'lucide:chevron-down'" :size="12" />
          </button>
          <span v-else class="w-3 shrink-0" aria-hidden="true" />
          <span :class="ui.key" data-part="key">{{ row.label }}:</span>
          <span :class="[ui.value, VALUE_TONE[row.kind]]" data-part="value">{{ row.value }}</span>
        </li>
      </ul>
    </template>
    <pre v-else-if="stack" :class="[ui.stack, stop === 0 ? MENU_FOCUS_RING : '']" :tabindex="stop" data-part="stack"><template v-for="(line, i) in stack" :key="i"><span :class="line.frame ? ui.frame : ui.error" :data-part="line.frame ? 'frame' : 'error'">{{ line.text }}</span>{{ "\n" }}</template></pre>
    <p v-else :class="[ui.message, stop === 0 ? MENU_FOCUS_RING : '']" :tabindex="stop" data-part="message">{{ message }}</p>
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </section>
</template>
