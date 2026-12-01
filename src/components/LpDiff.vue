<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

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
 */
import { useFocusKeeper } from "../composables/useFocusKeeper"
import { computed, ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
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
    labels?: Partial<DiffLabels>
  }>(),
  { mode: "unified", toggle: false, context: 3, sideLabels: false, beforeLabel: undefined, afterLabel: undefined },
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
  { label: labels.value.showAll, icon: "lucide:unfold-vertical", separatorBefore: true, disabled: !rows.value.some((r) => r.op === "gap"), onSelect: () => (allShown.value = true) },
  { label: labels.value.unified, selected: shownMode.value === "unified", separatorBefore: true, onSelect: () => (shownMode.value = "unified") },
  { label: labels.value.split, selected: shownMode.value === "split", onSelect: () => (shownMode.value = "split") },
])

const open = (at: number) => (opened.value = new Set([...opened.value, at]))
const tint = (op?: string) => (op === "add" ? "bg-action/10" : op === "remove" ? "bg-danger/10" : "")
const mark = (op?: string) => (op === "add" ? "+" : op === "remove" ? "−" : " ")
const said = (op?: string) => (op === "add" ? labels.value.added : op === "remove" ? labels.value.removed : undefined)

// Focus on a control that goes away (removed, disabled) moves to the one now in its place, not to <body>.
const keep = ref<HTMLElement | null>(null)
useFocusKeeper(keep)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => "overflow-hidden rounded-card border border-line bg-surface-soft text-xs")
</script>

<template>
  <div ref="keep" v-bind="rest" :class="rootClass" data-lp-diff :data-mode="shownMode" @contextmenu="forwardContextMenu">
    <!-- The menu inside the root, so the component stays one element (a Transition, v-show and $el work on it). -->
    <LpContextMenu :items="menu" :title="title">
    <div class="contents">
    <div class="flex items-center gap-3 border-b border-line bg-surface-raised px-3 py-2" data-part="header">
      <span v-if="title" class="truncate font-mono font-medium text-ink">{{ title }}</span>
      <span class="text-muted">
        <template v-if="unchanged">{{ labels.noChanges }}</template>
        <template v-else>
          <span class="text-action">+{{ added }}</span> <span class="text-danger">−{{ removed }}</span>
          <span class="sr-only">{{ labels.summary.replace("{added}", String(added)).replace("{removed}", String(removed)) }}</span>
        </template>
      </span>
      <LpSegmented
        v-if="toggle"
        v-model="shownMode"
        size="sm"
        class="ms-auto"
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
    <div :key="shownMode" class="overflow-x-auto font-mono leading-5">
      <!-- Which mark is which side, once, rather than a header over line numbers. -->
      <div
        v-if="sides && shownMode === 'unified'"
        class="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-surface px-3 py-1 font-sans text-muted"
        data-part="legend"
      >
        <span data-side="before"><span class="me-1 text-danger" aria-hidden="true">−</span>{{ sides.before }}</span>
        <span data-side="after"><span class="me-1 text-action" aria-hidden="true">+</span>{{ sides.after }}</span>
      </div>
      <table v-if="shownMode === 'unified'" class="w-full border-collapse">
        <tbody>
          <tr v-for="(r, i) in rows" :key="i" :class="[r.op === 'gap' ? '' : tint(r.op), 'fresh' in r ? 'animate-[fade-in_var(--duration-medium)_var(--ease-emphasized)] motion-reduce:animate-none' : '']" :data-op="r.op">
            <td v-if="r.op === 'gap'" colspan="4" class="p-0">
              <button type="button" class="w-full bg-surface px-3 py-1 text-start text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-ring" @click="open(r.at)">⋯ {{ labels.expand.replace("{n}", String(r.count)) }}</button>
            </td>
            <template v-else>
              <td class="w-10 select-none px-2 text-end text-muted/70">{{ r.a }}</td>
              <td class="w-10 select-none px-2 text-end text-muted/70">{{ r.b }}</td>
              <td class="w-4 select-none text-center" :class="r.op === 'add' ? 'text-action' : 'text-danger'" aria-hidden="true">{{ mark(r.op) }}</td>
              <td class="whitespace-pre pe-3 text-ink"><span v-if="said(r.op)" class="sr-only">{{ said(r.op) }}: </span>{{ r.text }}</td>
            </template>
          </tr>
        </tbody>
      </table>
      <table v-else class="w-full table-fixed border-collapse">
        <!-- Widths from here, not from the first row: the sides' heading spans two columns each. -->
        <colgroup><col class="w-10"><col><col class="w-10"><col></colgroup>
        <thead v-if="sides">
          <tr class="border-b border-line bg-surface font-sans text-muted" data-part="sides">
            <th colspan="2" scope="colgroup" class="border-e border-line px-2 py-1 text-start font-medium" data-side="before">{{ sides.before }}</th>
            <th colspan="2" scope="colgroup" class="px-2 py-1 text-start font-medium" data-side="after">{{ sides.after }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(p, i) in pairs" :key="i">
            <td v-if="p.kind === 'gap'" colspan="4" class="p-0">
              <button type="button" class="w-full bg-surface px-3 py-1 text-start text-muted hover:text-ink" @click="open(p.at)">⋯ {{ labels.expand.replace("{n}", String(p.count)) }}</button>
            </td>
            <template v-else>
              <td class="w-10 select-none px-2 text-end align-top text-muted/70" :class="tint(p.left?.op === 'same' ? '' : p.left?.op)">{{ p.left?.a }}</td>
              <td class="whitespace-pre-wrap break-all border-e border-line pe-2 text-ink" :class="tint(p.left?.op === 'same' ? '' : p.left?.op)"><span v-if="p.left && p.left.op !== 'same'" class="sr-only">{{ labels.removed }}: </span>{{ p.left?.text }}</td>
              <td class="w-10 select-none px-2 text-end align-top text-muted/70" :class="tint(p.right?.op === 'same' ? '' : p.right?.op)">{{ p.right?.b }}</td>
              <td class="whitespace-pre-wrap break-all pe-2 text-ink" :class="tint(p.right?.op === 'same' ? '' : p.right?.op)"><span v-if="p.right && p.right.op !== 'same'" class="sr-only">{{ labels.added }}: </span>{{ p.right?.text }}</td>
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
