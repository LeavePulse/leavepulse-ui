<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The code block's parts, for its `ui` prop, `lpConfig({ ui: { codeBlock } })` and `[data-part]` CSS. */
export type CodeBlockPart = "root" | "header" | "title" | "lang" | "actions" | "lock" | "copy" | "body" | "editor" | "pre" | "line" | "gutter" | "fold"
</script>

<script setup lang="ts">
/*
 * Code block with lightweight, theme-aware syntax highlighting (codeHighlight.ts
 * — zero deps, synchronous). Monospace, optional line numbers + wrapping, a copy
 * button, and an optional language label.
 *
 * Lock: `locked` (default true) is read-only. Set `:locked="false"` to make it an
 * editable code field — v-model writes back the text, highlighting stays in sync,
 * and a header toggle flips lock/unlock. Useful for editable config snippets.
 *
 * Folding: wrap a range in `// #region label` … `// #endregion` markers (or `#`
 * for shell/python/yaml/toml/properties) to make it collapsible — handy for boilerplate that
 * is useful but not essential to the point. The marker lines are removed from the
 * output and from copied text. `foldImports` additionally collapses a leading
 * import/package block automatically without markers. Regions collapse by default;
 * set `region:open` (e.g. `// #region label open`) to start expanded.
 */
import { computed, h, reactive, ref, watch, type FunctionalComponent } from "vue"
import { codeFileName, type CodeLang, tokenizeLines } from "./codeHighlight"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { fillLabel, joinMenus } from "./menuText"
import { useLabels } from "../composables/useLpConfig"
import { useTextHistory } from "../composables/useTextHistory"
import LpCollapse from "./LpCollapse.vue"
import LpCopyButton from "./LpCopyButton.vue"
import LpIcon from "./LpIcon.vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

/** Wording of the code block. `{n}` in `lines` is the line count. */
export type CodeBlockLabels = {
  unlock: string
  lock: string
  copy: string
  copied: string
  imports: string
  details: string
  lines: string
}

const props = withDefaults(
  defineProps<{
    /** The code (v-model when editable). */
    modelValue?: string
    lang?: CodeLang
    /** Show 1-based gutter line numbers. */
    lineNumbers?: boolean
    /** Wrap long lines instead of scrolling horizontally. */
    wrap?: boolean
    /** Read-only. Set false for an editable field with a lock toggle. */
    locked?: boolean
    /** Show the lock/unlock toggle in the header (opt-in editability). */
    lockToggle?: boolean
    /** Show the copy button. */
    copyable?: boolean
    /** Caption shown in the header (e.g. a filename). */
    title?: string
    /** Fixed height; defaults to content height. */
    height?: string
    /** Auto-collapse a leading import/package block (no markers needed). */
    foldImports?: boolean
    labels?: Partial<CodeBlockLabels>
    /**
     * Classes for the parts: root (the panel), header, title, lang (the
     * language chip), actions (the header's button row), lock (the lock
     * toggle), copy (the copy button), body (the scrolling area), editor (the
     * textarea while unlocked), pre, line (one line of code), gutter (its
     * number), fold (a fold's toggle row).
     */
    ui?: UiOverrides<CodeBlockPart>
    /**
     * Right-click menu over the code (or Shift+F10 on it, focused): Copy code,
     * Copy line N (the line under the pointer), Wrap lines, Download as
     * <file> (the title when it is a file name, else the language's
     * extension), then `menuItems`. Default on; false leaves the browser's
     * own. While unlocked the editor keeps the browser's text menu.
     */
    menu?: boolean
    /** The app's actions, below the built-ins. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  {
    menu: true,
    lang: "plain",
    locked: true,
    lockToggle: false,
    copyable: true,
    lineNumbers: false,
    wrap: false,
    foldImports: false,
  },
)

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void
  (e: "update:locked", value: boolean): void
  /** Wrap lines was switched from the menu; `v-model:wrap` keeps it. */
  (e: "update:wrap", value: boolean): void
}>()

/* Wrapping as shown: the prop, or what the menu switched it to since. */
const wrapped = ref(props.wrap)
watch(() => props.wrap, (value) => (wrapped.value = value))

const text = useLabels<CodeBlockLabels>(
  "codeBlock",
  {
    unlock: "Unlock to edit",
    lock: "Lock (read-only)",
    copy: "Copy code",
    copied: "Copied",
    imports: "imports",
    details: "details",
    /** `{n}` is replaced by the count. */
    lines: "({n} lines)",
  },
  () => props.labels,
)

const code = computed(() => props.modelValue ?? "")
const editorEl = ref<HTMLTextAreaElement | null>(null)
// Ctrl+Z that always works, a cleared or reformatted value included (see useTextHistory).
useTextHistory(editorEl, { value: () => code.value, enabled: () => !props.locked })
/* A trailing newline is not shown as a last empty line in a read-only block.
   An editable one keeps it: the textarea over the copy shows that line, and a
   copy one line shorter cannot scroll as far, so at the bottom of the file
   the two slid apart and the caret and selection landed a line off. */
const rawLines = computed(() => (props.locked ? code.value.replace(/\n$/, "") : code.value).split("\n"))

// ── fold parsing ─────────────────────────────────────────────
// A segment is either a run of plain lines or a collapsible region. Line objects
// carry their original 1-based number so the gutter stays truthful after markers
// are stripped.
type NumberedLine = { n: number; text: string }
type Segment =
  | { kind: "lines"; lines: NumberedLine[] }
  | { kind: "fold"; id: number; label: string; defaultOpen: boolean; lines: NumberedLine[] }

const REGION_START = /^\s*(?:\/\/|#|--)\s*#region\b\s*(.*?)\s*$/
const REGION_END = /^\s*(?:\/\/|#|--)\s*#endregion\b/
const IMPORT_LINE = /^\s*(?:import|package|use|from|#include|using)\b/

/** Split raw lines into plain/fold segments, dropping the marker lines. */
const segments = computed<Segment[]>(() => {
  const out: Segment[] = []
  const src = rawLines.value
  let plain: NumberedLine[] = []
  let foldId = 0

  const flushPlain = () => {
    if (plain.length) {
      out.push({ kind: "lines", lines: plain })
      plain = []
    }
  }

  // Optional automatic import fold: a leading block of import/package lines that
  // isn't already inside an explicit region.
  let i = 0
  if (props.foldImports && !REGION_START.test(src[0] ?? "")) {
    // Skip a leading blank line or two (rare), then collect the import run.
    let start = 0
    while (start < src.length && src[start].trim() === "") start++
    let end = start
    while (end < src.length && (IMPORT_LINE.test(src[end]) || src[end].trim() === "")) end++
    // Trim trailing blank lines back out of the region.
    let realEnd = end
    while (realEnd > start && src[realEnd - 1].trim() === "") realEnd--
    if (realEnd - start >= 1) {
      // Keep any lines before `start` as plain (e.g. a leading blank).
      for (let k = 0; k < start; k++) plain.push({ n: k + 1, text: src[k] })
      flushPlain()
      const lines: NumberedLine[] = []
      for (let k = start; k < realEnd; k++) lines.push({ n: k + 1, text: src[k] })
      out.push({ kind: "fold", id: foldId++, label: text.value.imports, defaultOpen: false, lines })
      i = realEnd
    }
  }

  for (; i < src.length; i++) {
    const line = src[i]
    const startMatch = line.match(REGION_START)
    if (startMatch) {
      flushPlain()
      const rest = startMatch[1] ?? ""
      const defaultOpen = /\bopen\b/.test(rest)
      const label = rest.replace(/\bopen\b/, "").trim() || text.value.details
      const lines: NumberedLine[] = []
      i++
      for (; i < src.length; i++) {
        if (REGION_END.test(src[i])) break
        lines.push({ n: i + 1, text: src[i] })
      }
      out.push({ kind: "fold", id: foldId++, label, defaultOpen, lines })
      continue
    }
    plain.push({ n: i + 1, text: line })
  }
  flushPlain()
  return out
})

const hasFolds = computed(() => segments.value.some((s) => s.kind === "fold"))
const editing = computed(() => !props.locked && !hasFolds.value)

// Per-region open state, keyed by fold id, defaulting to each region's declared
// open flag. Reset when the set of folds changes.
const openState = reactive<Record<number, boolean>>({})
watch(
  segments,
  (segs) => {
    for (const key of Object.keys(openState)) delete openState[Number(key)]
    for (const s of segs) if (s.kind === "fold") openState[s.id] = s.defaultOpen
  },
  { immediate: true },
)
function toggleFold(id: number) {
  openState[id] = !openState[id]
}

/* Highlighted once for the whole snippet, so a block comment that spans lines
   is coloured as one; looked up by the line's 1-based number. */
const highlighted = computed(() => tokenizeLines(rawLines.value, props.lang))
function tokens(n: number) {
  return highlighted.value[n - 1] ?? []
}

/* The textarea is the scroller while editing; the highlighted copy under it
   follows, or the caret drifts over the wrong text on a long line. */
const preEl = ref<HTMLElement | null>(null)
function syncScroll(e: Event) {
  const area = e.target as HTMLTextAreaElement
  if (!preEl.value) return
  preEl.value.scrollLeft = area.scrollLeft
  preEl.value.scrollTop = area.scrollTop
}

// Copied text is the real code with marker lines removed (so it pastes clean),
// regardless of what's currently collapsed.
const copyText = computed(() =>
  segments.value
    .flatMap((s) => s.lines.map((l) => l.text))
    .join("\n"),
)

const showHeader = computed(
  () => Boolean(props.title || props.lang !== "plain" || props.copyable || props.lockToggle),
)

function toggleLock() {
  emit("update:locked", !props.locked)
}

/* The line a right-click landed on, 0 for none: read from the drawn line, whose number survives folds. */
const host = useMenuHost<number>(
  (event) => {
    const target = event.target as Element | null
    if (target?.closest?.("textarea")) return false
    return Number(target?.closest?.("[data-line]")?.getAttribute("data-line") ?? 0)
  },
  (b, n) => {
    const t = b.labels.value
    const line = n ? rawLines.value[n - 1] : undefined
    const name = codeFileName(props.title, props.lang)
    return {
      title: props.title,
      items: joinMenus(
        [
          b.copyItem(copyText.value, t.copyCode),
          ...(line !== undefined ? [b.copyItem(line, fillLabel(t.copyLine, { line: n }))] : []),
        ],
        [
          {
            label: t.wrapLines,
            icon: "lucide:corner-down-left",
            checked: wrapped.value,
            onSelect: () => {
              wrapped.value = !wrapped.value
              emit("update:wrap", wrapped.value)
            },
          },
          b.saveTextItem(name, copyText.value, "text/plain;charset=utf-8"),
        ],
        props.menuItems,
      ),
    }
  },
  { enabled: () => props.menu },
)

function onInput(e: Event) {
  emit("update:modelValue", (e.target as HTMLTextAreaElement).value)
}

// A code block is a framed panel; embedding one inside another panel means dropping its border or its radius, which a consumer can only do from the outside.
const ui = useUi<CodeBlockPart>(
  "codeBlock",
  () => ({
    root: "overflow-hidden rounded-card border border-line bg-surface font-mono text-xs",
    header: "flex items-center gap-2 border-b border-line bg-surface-soft px-3 py-1.5 text-muted",
    title: "truncate text-ink",
    lang: "rounded-small bg-surface px-1.5 py-0.5 text-[10px] uppercase tracking-wide",
    actions: "ml-auto flex items-center gap-1",
    lock: "group/lock flex items-center gap-1 rounded-small px-1.5 py-1 outline-none transition-colors duration-[var(--duration-fast)] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
    copy: "size-auto aspect-auto rounded-small px-1.5 py-1 font-normal hover:bg-transparent",
    body: "lp-scrollbar-none relative",
    editor:
      "lp-entry lp-scrollbar-none absolute inset-0 size-full resize-none overflow-auto whitespace-pre bg-transparent p-3 leading-relaxed text-transparent caret-brand outline-none",
    pre: "lp-scrollbar-none m-0 overflow-auto p-3 leading-relaxed",
    line: "block min-h-[1.4em]",
    gutter: "mr-3 inline-block w-7 select-none text-right text-muted/60",
    fold: "lp-fold-toggle flex w-full items-center gap-1.5 rounded-small px-1 py-0.5 text-left text-muted outline-none transition-colors duration-[var(--duration-fast)] hover:text-ink focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

// One line of code, plain or inside a fold. Built without a template so no
// whitespace can reach the <pre> it renders into.
const CodeLine: FunctionalComponent<{ n: number }> = ({ n }) =>
  h("span", { class: ui.value.line, "data-part": "line", "data-line": n }, [
    props.lineNumbers
      ? h("span", { class: ui.value.gutter, "data-part": "gutter", "aria-hidden": "true" }, n)
      : null,
    ...tokens(n).map((tok, j) => h("span", { key: j, class: tok.cls }, tok.text)),
  ])
</script>

<template>
  <div
    data-part="root"
    :class="rootClass"
    :data-lp-menu-host="menu ? '' : undefined"
    v-bind="rest"
    data-lp-code-block
    @contextmenu="host.onContextMenu">
    <!-- Header. Folds away and back when the flags that fill it are switched. -->
    <LpCollapse :open="showHeader">
    <div
      :class="ui.header"
      data-part="header"
    >
      <span v-if="title" :class="ui.title" data-part="title">{{ title }}</span>
      <span v-if="lang !== 'plain'" :class="ui.lang" data-part="lang">
        {{ lang }}
      </span>
      <div :class="ui.actions" data-part="actions">
        <button
          v-if="lockToggle"
          type="button"
          :class="ui.lock"
          data-part="lock"
          :aria-label="locked ? text.unlock : text.lock"
          @click="toggleLock"
        >
          <LpIcon
            :name="locked ? 'lucide:lock' : 'lucide:lock-open'"
            :size="13"
            class="transition-transform duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] group-active/lock:scale-90"
          />
        </button>
        <!-- The kit's copy button, trimmed to the header's compact row (the
             lock toggle's box beside it). Its tick is the whole confirmation,
             so no toast: the header is right under the pointer that clicked. -->
        <LpCopyButton
          v-if="copyable"
          :value="copyText"
          size="xs"
          variant="muted"
          :class="ui.copy"
          data-part="copy"
          :labels="{ copy: text.copy, copied: text.copied }"
        />
      </div>
    </div>
    </LpCollapse>

    <!-- Body. When there are no folds this stays a plain overlay editor; with
         folds we render segments (the textarea editor is folding-agnostic and is
         only used when unlocked, which authored docs never combine with folds). -->
    <div
      :style="height ? { height } : undefined"
      :class="[ui.body, height ? (editing ? 'overflow-hidden' : 'overflow-auto') : '']"
      data-part="body"
    >
      <!-- Editable overlay: only when unlocked and there are no folds. -->
      <textarea
        v-if="!locked && !hasFolds"
        ref="editorEl"
        :value="code"
        spellcheck="false"
        data-part="editor"
        :class="[ui.editor, wrapped ? 'whitespace-pre-wrap break-words' : 'whitespace-pre', lineNumbers ? 'pl-13' : '']"
        @input="onInput"
        @scroll="syncScroll"
      />
      <pre
        ref="preEl"
        data-part="pre"
        :tabindex="menu && !editing ? 0 : undefined"
        :class="[
          ui.pre,
          menu && !editing ? 'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring' : '',
          wrapped ? 'whitespace-pre-wrap break-words' : 'whitespace-pre',
          editing ? 'lp-entry pointer-events-none' : '',
          editing && height ? 'h-full overflow-hidden' : '',
        ]"
      ><code class="block"><template
          v-for="(seg, s) in segments"
          :key="s"
        ><!-- Plain lines --><template v-if="seg.kind === 'lines'"><CodeLine
              v-for="ln in seg.lines"
              :key="'l' + ln.n"
              :n="ln.n"
            /></template><!-- Fold region --><template
            v-else
          ><button
              type="button"
              :class="ui.fold"
              data-part="fold"
              :aria-expanded="openState[seg.id]"
              @click="toggleFold(seg.id)"
            ><LpIcon
                :name="openState[seg.id] ? 'lucide:chevron-down' : 'lucide:chevron-right'"
                :size="12"
                class="shrink-0"
              /><span class="select-none">{{ openState[seg.id] ? seg.label : seg.label + ' …' }}</span><span
                v-if="!openState[seg.id]"
                class="select-none text-muted/50"
              >{{ text.lines.replace("{n}", String(seg.lines.length)) }}</span></button><template
              v-if="openState[seg.id]"
            ><CodeLine
                v-for="ln in seg.lines"
                :key="'f' + ln.n"
                :n="ln.n"
              /></template></template></template></code></pre>
    </div>
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </div>
</template>
