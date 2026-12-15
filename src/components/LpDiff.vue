<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The diff's parts, for its `ui` prop, `lpConfig({ ui: { diff } })` and `[data-part]` CSS. */
export type DiffPart = "root" | "header" | "title" | "summary" | "toggle" | "body" | "legend" | "table" | "sides" | "row" | "gutter" | "mark" | "line" | "gap"

/** Wording of LpDiff. */
export type DiffLabels = {
  /** "{added} added, {removed} removed" in the header. */
  summary: string
  /** The button that unfolds a gap of `{n}` unchanged lines. */
  expand: string
  unified: string
  split: string
  noChanges: string
  /** Said before a line that was added / removed. */
  added: string
  removed: string
  /** The right-click menu. */
  copyBefore: string
  copyAfter: string
  showAll: string
  /** The sides' names, with `sideLabels`: over each column in split view, in a legend in unified. */
  before: string
  after: string
}
</script>

<script setup lang="ts">
/*
 * What changed between two texts, line by line: server.properties before and
 * after an edit, a config in the audit log, a migration's preview before Apply.
 *
 *   <LpDiff :before="oldConfig" :after="newConfig" title="server.properties" />
 *
 * - `mode="unified"` (one column, − and + lines) or `"split"` (before | after
 *   side by side); `toggle` shows a switch between them in the header.
 * - Long unchanged runs fold to a "N unchanged lines" button, keeping
 *   `context` lines around each change.
 * - Removed lines are tinted danger, added action, with their line numbers.
 *   A screen reader hears each line's change as "added" / "removed".
 * - Unfolded lines and a switch of view fade in. The right-click menu copies
 *   either side, shows every line, and switches the view.
 * - `prose` is for text people wrote rather than code (a form field, a task's
 *   description): the body font, and long lines wrap at word boundaries
 *   instead of scrolling sideways. `wrap` sets the wrapping on its own; code
 *   keeps one line per row and scrolls, as an editor shows it.
 *
 *   <LpDiff :before="saved.description" :after="draft.description" prose />
 */
import { useFocusKeeper } from "../composables/useFocusKeeper"
import { computed, ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { diffLines, foldUnchanged, type DiffLine } from "./diff"
import { useClipboard } from "../composables/useClipboard"
import { forwardContextMenu } from "../composables/menuRoot"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpSegmented from "./LpSegmented.vue"

const props = withDefaults(
  defineProps<{
    before: string
    after: string
    title?: string
    mode?: "unified" | "split"
    toggle?: boolean
    /** Unchanged lines kept around a change; the rest fold. */
    context?: number
    /**
     * Name the two sides, apart from the title: over each column in split
     * view, and as a − / + legend in unified view. "Before" and "After" from
     * the labels unless `beforeLabel` / `afterLabel` say what they are
     * ("Saved", "Draft"); giving either turns this on.
     */
    sideLabels?: boolean
    beforeLabel?: string
    afterLabel?: string
    /** Text people wrote, not code: the body font, and long lines wrap (unless `wrap` is false). */
    prose?: boolean
    /** Long lines wrap instead of scrolling sideways. Default: on with `prose`, off for code. */
    wrap?: boolean
    labels?: Partial<DiffLabels>
    /**
     * Classes per part: root, header (the bar on top), title, summary (the
     * +/− counts), toggle (the unified / split switch), body (the scrolling
     * code), legend (which mark is which side), table, sides (the split
     * view's side names), row, gutter (a line number), mark (the + or −),
     * line (a line's text), gap (the button that unfolds unchanged lines).
     */
    ui?: UiOverrides<DiffPart>
  }>(),
  { mode: "unified", toggle: false, context: 3, sideLabels: false, beforeLabel: undefined, afterLabel: undefined, prose: false, wrap: undefined },
)
const labels = useLabels<DiffLabels>(
  "diff",
  { summary: "{added} added, {removed} removed", expand: "{n} unchanged lines", unified: "Unified", split: "Split", noChanges: "No changes", added: "Added", removed: "Removed", copyBefore: "Copy before", copyAfter: "Copy after", showAll: "Show all lines", before: "Before", after: "After" },
  () => props.labels,
)

const shownMode = ref(props.mode)
const sides = computed(() =>
  props.sideLabels || props.beforeLabel !== undefined || props.afterLabel !== undefined
    ? { before: props.beforeLabel ?? labels.value.before, after: props.afterLabel ?? labels.value.after }
    : null,
)
const lines = computed(() => diffLines(props.before, props.after))
const opened = ref(new Set<number>())
const rows = computed(() => {
  const folded = foldUnchanged(lines.value, props.context)
  if (allShown.value) return lines.value
  return folded.flatMap((r) => (r.op === "gap" && opened.value.has(r.at) ? lines.value.slice(r.at, r.at + r.count).map((l) => ({ ...l, fresh: true })) : [r]))
})
const added = computed(() => lines.value.filter((l) => l.op === "add").length)
const removed = computed(() => lines.value.filter((l) => l.op === "remove").length)
const unchanged = computed(() => added.value + removed.value === 0)

/* Split view: removals on the left facing additions on the right, row for row. */
const pairs = computed(() => {
  const out: ({ kind: "gap"; count: number; at: number } | { kind: "line"; left?: DiffLine; right?: DiffLine })[] = []
  const list = rows.value
  for (let k = 0; k < list.length; ) {
    const r = list[k]!
    if (r.op === "gap") {
      out.push({ kind: "gap", count: r.count, at: r.at })
      k++
    } else if (r.op === "same") {
      out.push({ kind: "line", left: r, right: r })
      k++
    } else {
      const rem: DiffLine[] = []
      const add: DiffLine[] = []
      while (k < list.length && list[k]!.op === "remove") rem.push(list[k++] as DiffLine)
      while (k < list.length && list[k]!.op === "add") add.push(list[k++] as DiffLine)
      for (let i = 0; i < Math.max(rem.length, add.length); i++) out.push({ kind: "line", left: rem[i], right: add[i] })
    }
  }
  return out
})

const clipboard = useClipboard()
const allShown = ref(false)
// New texts, new gaps: what was unfolded belonged to the old ones.
watch(() => [props.before, props.after], () => {
  opened.value = new Set()
  allShown.value = false
})
watch(() => props.mode, (m) => (shownMode.value = m))
const menu = computed<ContextMenuItemDef[]>(() => [
  { label: labels.value.copyBefore, icon: "lucide:copy", onSelect: () => void clipboard.copy(props.before) },
  { label: labels.value.copyAfter, icon: "lucide:copy", onSelect: () => void clipboard.copy(props.after) },
  { label: labels.value.showAll, icon: "lucide:unfold-vertical", separatorBefore: true, disabled: !hasGap.value, onSelect: () => (allShown.value = true) },
  { label: labels.value.unified, selected: shownMode.value === "unified", separatorBefore: true, onSelect: () => (shownMode.value = "unified") },
  { label: labels.value.split, selected: shownMode.value === "split", onSelect: () => (shownMode.value = "split") },
])

const hasGap = computed(() => rows.value.some((r) => r.op === "gap"))
const bodyStop = computed(() => !props.toggle && !hasGap.value)
const summaryText = computed(() => labels.value.summary.replace("{added}", String(added.value)).replace("{removed}", String(removed.value)))

const wraps = computed(() => props.wrap ?? props.prose)
/* A wrapped line breaks at words, and inside a word only when the word alone is wider than the column (a URL). */
const lineFlow = computed(() => (wraps.value ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "whitespace-pre"))
const splitFlow = computed(() => (wraps.value ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "whitespace-pre-wrap break-all"))

const open = (at: number) => (opened.value = new Set([...opened.value, at]))
const tint = (op?: string) => (op === "add" ? "bg-action/10" : op === "remove" ? "bg-danger/10" : "")
const mark = (op?: string) => (op === "add" ? "+" : op === "remove" ? "−" : " ")
const said = (op?: string) => (op === "add" ? labels.value.added : op === "remove" ? labels.value.removed : undefined)

// Focus on a control that goes away (removed, disabled) moves to the one now in its place, not to <body>.
const keep = ref<HTMLElement | null>(null)
useFocusKeeper(keep)
const ui = useUi<DiffPart>(
  "diff",
  () => ({
    root: "overflow-hidden rounded-card border border-line bg-surface-soft text-xs",
    header: "flex items-center gap-3 border-b border-line bg-surface-raised px-3 py-2",
    title: "truncate font-mono font-medium text-ink",
    summary: "text-muted",
    toggle: "ms-auto",
    body: props.prose ? "overflow-x-auto font-sans text-sm leading-6" : "overflow-x-auto font-mono leading-5",
    legend: "flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-surface px-3 py-1 font-sans text-muted",
    table: "w-full border-collapse",
    sides: "border-b border-line bg-surface font-sans text-muted",
    row: "",
    gutter: "w-10 select-none px-2 text-end text-muted/70",
    mark: "w-4 select-none text-center",
    line: "text-ink",
    gap: "w-full bg-surface px-3 py-1 text-start text-muted hover:text-ink",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="keep" v-bind="rest" :class="rootClass" data-lp-diff data-part="root" :data-mode="shownMode" :data-wrap="wraps ? '' : undefined" @contextmenu="forwardContextMenu">
    <!-- The menu inside the root, so the component stays one element (a Transition, v-show and $el work on it). -->
    <LpContextMenu :items="menu" :title="title">
    <div class="contents">
    <div :class="ui.header" data-part="header">
      <span v-if="title" :class="ui.title" data-part="title">{{ title }}</span>
      <span :class="ui.summary" data-part="summary">
        <template v-if="unchanged">{{ labels.noChanges }}</template>
        <template v-else>
          <span class="text-action">+{{ added }}</span> <span class="text-danger">−{{ removed }}</span>
          <span class="sr-only">{{ summaryText }}</span>
        </template>
      </span>
      <LpSegmented
        v-if="toggle"
        v-model="shownMode"
        size="sm"
        :class="ui.toggle"
        data-part="toggle"
        :options="[{ value: 'unified', label: labels.unified }, { value: 'split', label: labels.split }]"
        :aria-label="title"
      />
    </div>
    <Transition
      mode="out-in"
      enter-active-class="transition-opacity duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      enter-from-class="opacity-0"
      leave-active-class="transition-opacity duration-[var(--duration-fast)] motion-reduce:transition-none"
      leave-to-class="opacity-0"
    >
    <!-- With no view switch and no gap button there is nothing in the diff
         to focus: the body (a scroller anyway) takes the Tab stop, so
         Shift+F10 / the menu key reach the menu. -->
    <div
      :key="shownMode"
      :class="[ui.body, bodyStop ? 'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring' : '']"
      :tabindex="bodyStop ? 0 : undefined"
      :role="bodyStop ? 'group' : undefined"
      :aria-label="bodyStop ? title || summaryText : undefined"
      data-part="body"
    >
      <!-- Which mark is which side, once, rather than a header over line numbers. -->
      <div
        v-if="sides && shownMode === 'unified'"
        :class="ui.legend"
        data-part="legend"
      >
        <span data-side="before"><span class="me-1 text-danger" aria-hidden="true">−</span>{{ sides.before }}</span>
        <span data-side="after"><span class="me-1 text-action" aria-hidden="true">+</span>{{ sides.after }}</span>
      </div>
      <table v-if="shownMode === 'unified'" :class="[ui.table, wraps ? 'table-fixed' : '']" data-part="table">
        <!-- Wrapped, the text column takes what the numbers and the mark leave, so a long line breaks instead of widening the table. -->
        <colgroup v-if="wraps"><col class="w-10"><col class="w-10"><col class="w-4"><col></colgroup>
        <tbody>
          <tr v-for="(r, i) in rows" :key="i" data-part="row" :class="[ui.row, r.op === 'gap' ? '' : tint(r.op), 'fresh' in r ? 'animate-[fade-in_var(--duration-medium)_var(--ease-emphasized)] motion-reduce:animate-none' : '']" :data-op="r.op">
            <td v-if="r.op === 'gap'" colspan="4" class="p-0">
              <button type="button" :class="[ui.gap, 'focus-visible:outline-2 focus-visible:outline-ring']" data-part="gap" @click="open(r.at)">⋯ {{ labels.expand.replace("{n}", String(r.count)) }}</button>
            </td>
            <template v-else>
              <td :class="[ui.gutter, wraps ? 'align-top' : '']" data-part="gutter">{{ r.a }}</td>
              <td :class="[ui.gutter, wraps ? 'align-top' : '']" data-part="gutter">{{ r.b }}</td>
              <td :class="[ui.mark, r.op === 'add' ? 'text-action' : 'text-danger', wraps ? 'align-top' : '']" aria-hidden="true" data-part="mark">{{ mark(r.op) }}</td>
              <td :class="[lineFlow, 'pe-3', ui.line]" data-part="line"><span v-if="said(r.op)" class="sr-only">{{ said(r.op) }}: </span>{{ r.text }}</td>
            </template>
          </tr>
        </tbody>
      </table>
      <table v-else :class="[ui.table, 'table-fixed']" data-part="table">
        <!-- Widths from here, not from the first row: the sides' heading spans two columns each. -->
        <colgroup><col class="w-10"><col><col class="w-10"><col></colgroup>
        <thead v-if="sides">
          <tr :class="ui.sides" data-part="sides">
            <th colspan="2" scope="colgroup" class="border-e border-line px-2 py-1 text-start font-medium" data-side="before">{{ sides.before }}</th>
            <th colspan="2" scope="colgroup" class="px-2 py-1 text-start font-medium" data-side="after">{{ sides.after }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(p, i) in pairs" :key="i" :class="ui.row || undefined" data-part="row">
            <td v-if="p.kind === 'gap'" colspan="4" class="p-0">
              <button type="button" :class="ui.gap" data-part="gap" @click="open(p.at)">⋯ {{ labels.expand.replace("{n}", String(p.count)) }}</button>
            </td>
            <template v-else>
              <td :class="[ui.gutter, 'align-top', tint(p.left?.op === 'same' ? '' : p.left?.op)]" data-part="gutter">{{ p.left?.a }}</td>
              <td :class="[splitFlow, 'border-e border-line pe-2', ui.line, tint(p.left?.op === 'same' ? '' : p.left?.op)]" data-part="line"><span v-if="p.left && p.left.op !== 'same'" class="sr-only">{{ labels.removed }}: </span>{{ p.left?.text }}</td>
              <td :class="[ui.gutter, 'align-top', tint(p.right?.op === 'same' ? '' : p.right?.op)]" data-part="gutter">{{ p.right?.b }}</td>
              <td :class="[splitFlow, 'pe-2', ui.line, tint(p.right?.op === 'same' ? '' : p.right?.op)]" data-part="line"><span v-if="p.right && p.right.op !== 'same'" class="sr-only">{{ labels.added }}: </span>{{ p.right?.text }}</td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
    </Transition>
      </div>
    </LpContextMenu>
  </div>
</template>
