<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The code block's parts, for its `ui` prop, `lpConfig({ ui: { codeBlock } })` and `[data-part]` CSS. */
export type CodeBlockPart = "root" | "header" | "title" | "lang" | "actions" | "lock" | "copy" | "body" | "editor" | "pre" | "line" | "gutter" | "fold" | "locked" | "completions" | "completion" | "docs" | "tip"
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
 *
 * Editing aids (generic, for config editors and the like; the logic is in
 * codeEditing.ts, the popups load on first use):
 * - `completions(at)` — suggestions at the caret, asked shortly after a word
 *   character is typed and on Ctrl+Space (or Ctrl+I), again on each keystroke while open
 *   (the latest answer wins). A listbox at the caret with each item's kind,
 *   detail and, beside it, the active item's documentation. ↑/↓, PageUp/Down,
 *   Home/End move; Enter or Tab (or a click) writes it and emits `complete`
 *   with the item (its `path` untouched); Esc, blur, leaving the word or no
 *   match closes it. Closed, Tab and Enter do what they always did.
 * - `hover(at)` — documentation for the word under the pointer (locked or not)
 *   after a short pause, or under the caret on Alt+F1. Escape hides it; Tab
 *   steps into its link.
 * - `lockedLines` — 0-based inclusive line runs nobody may edit: tinted, with
 *   a lock in the left margin whose hover shows the reason. Typing, deleting
 *   into them or the line breaks around them, paste, cut, drop, IME and the
 *   kit's undo are all refused; a new line above or below the run is fine.
 *   A refusal shows the reason (and the lock's action, reached with Tab) by
 *   the caret until the caret moves or Esc, and emits `locked-edit`. The
 *   indexes are of the current text: recompute them when it changes.
 * Positions come from monospace metrics (a measured character, the drawn line
 * boxes); with `wrap` a wrapped line's column is approximated per row.
 */
import { computed, defineAsyncComponent, h, nextTick, onBeforeUnmount, reactive, ref, shallowRef, useId, watch, type FunctionalComponent } from "vue"
import {
  applyEdit,
  completionEdit,
  cursorAt,
  diffEdit,
  editFromInput,
  filterCompletions,
  isWordChar,
  lineStart,
  lockedLineMap,
  lockSpans,
  refusedBy,
  visualColumn,
  columnAtVisual,
  wordAt,
  wordBefore,
  type CodeCompletion,
  type CodeCursor,
  type CodeHover,
  type CodeHoverAt,
  type CodeLockedEdit,
  type CodeLockedLines,
  type TextEdit,
} from "./codeEditing"
import { matchesCombo } from "../composables/useHotkeys"
import { nodeWindow } from "../composables/realm"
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
  /** The completion list's name for assistive tech. */
  suggestions: string
  /** Read out after a deprecated suggestion. */
  deprecated: string
  /** A hover tip's link when `href` comes without `hrefLabel`. */
  learnMore: string
  /** Title of the note shown when an edit into a locked line is refused. */
  lockedLine: string
  /** The editor's accessible name when the block has no title. */
  editor: string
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
     * number), fold (a fold's toggle row), locked (a locked line's lock icon),
     * completions (the suggestion panel), completion (one suggestion), docs
     * (the active suggestion's documentation), tip (the hover or refusal tip).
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
    /**
     * Suggestions at the caret while editing. Asked a moment after a word
     * character is typed and on Ctrl+Space (or Ctrl+I), and again on every keystroke while
     * the list is open; an async answer that a newer question overtook is
     * dropped. The kit keeps the items that match the text each would replace
     * (prefix matches first) and closes the list when none do.
     */
    completions?: (at: CodeCursor) => CodeCompletion[] | Promise<CodeCompletion[]>
    /**
     * Documentation for the word under the pointer (locked or not), or under
     * the caret on Alt+F1. Null shows nothing.
     */
    hover?: (at: CodeHoverAt) => CodeHover | null
    /**
     * Lines nobody may edit (0-based, inclusive), each with the reason shown
     * when an edit is refused and an optional action. They index the current
     * text: recompute them whenever the text changes.
     */
    lockedLines?: CodeLockedLines[]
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
  /** An edit ran into `lockedLines` and was refused. */
  (e: "locked-edit", value: CodeLockedEdit): void
  /** A suggestion was written into the text. */
  (e: "complete", item: CodeCompletion): void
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
    suggestions: "Suggestions",
    deprecated: "deprecated",
    learnMore: "Learn more",
    lockedLine: "This line is locked",
    editor: "Code editor",
  },
  () => props.labels,
)

const code = computed(() => props.modelValue ?? "")
const editorEl = ref<HTMLTextAreaElement | null>(null)
// Ctrl+Z that always works, a cleared or reformatted value included (see useTextHistory).
// An undo or redo that would rewrite a locked line is refused like typing into one.
useTextHistory(editorEl, {
  value: () => code.value,
  enabled: () => !props.locked,
  accept: (next, current) => !refuse(current, diffEdit(current, next)),
})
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

// ── editing aids: completions, hover tips, locked lines ──────

const CodeCompletions = defineAsyncComponent(() => import("./CodeCompletions.vue"))
const CodeTip = defineAsyncComponent(() => import("./CodeTip.vue"))
const uid = useId()
const listId = `lp-code-${uid}-list`
const tipId = `lp-code-${uid}-tip`

/* Where things are drawn. The pre's line spans carry the layout (wrapping,
   folds, scroll); one character's width, measured once, places the column. */
let charWidth = 0
function measureChar(): number {
  const code = preEl.value?.querySelector("code")
  if (charWidth || !code) return charWidth
  const probe = code.ownerDocument.createElement("span")
  probe.textContent = "x".repeat(64)
  probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre"
  code.appendChild(probe)
  charWidth = probe.getBoundingClientRect().width / 64
  probe.remove()
  return charWidth
}
function lineEl(index: number): HTMLElement | null {
  return preEl.value?.querySelector<HTMLElement>(`[data-line="${index + 1}"]`) ?? null
}
function layout() {
  const pre = preEl.value!
  const win = nodeWindow(pre)
  const style = win.getComputedStyle(pre)
  const gutter = pre.querySelector<HTMLElement>("[data-part=gutter]")
  const gutterWidth = gutter ? gutter.getBoundingClientRect().width + parseFloat(win.getComputedStyle(gutter).marginRight || "0") : 0
  return {
    lineHeight: parseFloat(style.lineHeight) || 18,
    tabSize: parseInt(style.tabSize) || 8,
    char: measureChar() || 7,
    gutterWidth,
  }
}
/** The on-screen box of `column` on 0-based `line` (one character wide), or null when the line is not drawn. */
function columnRect(line: number, column: number, length = 1): DOMRect | null {
  const el = lineEl(line)
  if (!el) return null
  const m = layout()
  const rect = el.getBoundingClientRect()
  const text = rawLines.value[line] ?? ""
  const visual = visualColumn(text, column, m.tabSize)
  const perRow = wrapped.value ? Math.max(1, Math.floor((rect.width - m.gutterWidth) / m.char)) : Infinity
  const row = Number.isFinite(perRow) ? Math.floor(visual / perRow) : 0
  const x = rect.left + m.gutterWidth + (visual - row * (Number.isFinite(perRow) ? perRow : 0)) * m.char
  return new DOMRect(x, rect.top + row * m.lineHeight, Math.max(1, length) * m.char, m.lineHeight)
}
/** The 0-based line and column under a point, and whether it is left of the text (the gutter). */
function pointAt(x: number, y: number): { line: number; column: number; gutter: boolean } | null {
  const lines = preEl.value?.querySelectorAll<HTMLElement>("[data-line]")
  if (!lines?.length) return null
  let lo = 0
  let hi = lines.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (lines[mid]!.getBoundingClientRect().top <= y) lo = mid
    else hi = mid - 1
  }
  const el = lines[lo]!
  const rect = el.getBoundingClientRect()
  if (y < rect.top || y >= rect.bottom) return null
  const line = Number(el.dataset.line) - 1
  const m = layout()
  const left = rect.left + m.gutterWidth
  const perRow = wrapped.value ? Math.max(1, Math.floor((rect.width - m.gutterWidth) / m.char)) : 0
  const row = perRow ? Math.floor((y - rect.top) / m.lineHeight) : 0
  const visual = Math.max(0, (x - left) / m.char) + row * perRow
  return { line, column: columnAtVisual(rawLines.value[line] ?? "", Math.floor(visual), m.tabSize), gutter: x < left }
}

/* Locked lines, by index for drawing and as offsets for refusing edits. */
const lockedMap = computed(() => lockedLineMap(props.lockedLines))

/* The tip on show: where it points (read live, so it follows a scroll), what it says, and for a
   keyboard-bound one the caret it was shown at (moving the caret hides it). */
type Tip = { kind: "hover" | "refusal" | "lock"; at: () => DOMRect | null; title?: string; body: string; href?: string; hrefLabel?: string; action?: CodeLockedLines["action"]; caret?: number }
const tip = shallowRef<Tip | null>(null)
const tipWanted = ref(false)
const tipRef = ref<{ focus: () => boolean } | null>(null)
function showTip(next: Tip) {
  tipWanted.value = true
  tip.value = next
}
function hideTip(kind?: Tip["kind"]) {
  if (!kind || tip.value?.kind === kind) tip.value = null
}

/* True (and the reason shown, the event sent) when `edit` on `source` would change a locked line. */
function refuse(source: string, edit: TextEdit): boolean {
  if (!props.lockedLines?.length || (edit.from === edit.to && !edit.insert)) return false
  const span = refusedBy(source, lockSpans(source, props.lockedLines), edit)
  if (!span) return false
  const el = editorEl.value
  const caret = el?.selectionStart ?? edit.from
  const at = cursorAt(source, caret)
  showTip({
    kind: "refusal",
    at: () => columnRect(at.line, at.column),
    title: text.value.lockedLine,
    body: span.lock.reason,
    action: span.lock.action,
    caret,
  })
  emit("locked-edit", { range: { from: span.lock.from, to: span.lock.to }, reason: span.lock.reason })
  return true
}

/* A composition (IME) that started inside a locked line: shown while it runs, then taken back. */
let blockedComposition: { value: string; start: number; end: number } | null = null

function onBeforeInput(event: Event) {
  const e = event as InputEvent
  const el = e.currentTarget as HTMLTextAreaElement
  if (!props.lockedLines?.length || e.inputType.startsWith("history") || e.isComposing) return
  const edit = editFromInput(el.value, el.selectionStart, el.selectionEnd, e.inputType, e.data)
  if (edit && refuse(el.value, edit)) e.preventDefault()
}

function onCompositionStart(event: CompositionEvent) {
  const el = event.currentTarget as HTMLTextAreaElement
  blockedComposition = null
  if (!props.lockedLines?.length) return
  const spans = lockSpans(el.value, props.lockedLines)
  if (refusedBy(el.value, spans, { from: el.selectionStart, to: el.selectionEnd, insert: "x" }))
    blockedComposition = { value: el.value, start: el.selectionStart, end: el.selectionEnd }
}
function onCompositionEnd(event: CompositionEvent) {
  const el = event.currentTarget as HTMLTextAreaElement
  if (!blockedComposition) return
  const was = blockedComposition
  blockedComposition = null
  refuse(was.value, { from: was.start, to: was.end, insert: event.data || "x" })
  el.value = was.value
  el.setSelectionRange(was.start, was.end)
}

function onInput(e: Event) {
  const el = e.target as HTMLTextAreaElement
  if (blockedComposition) return
  // What beforeinput could not tell in advance (a drop, an unusual deletion) is checked on the result.
  if (props.lockedLines?.length && el.value !== code.value && !(e as InputEvent).inputType?.startsWith("history")) {
    const edit = diffEdit(code.value, el.value, el.selectionEnd)
    if (refuse(code.value, edit)) {
      el.value = code.value
      el.setSelectionRange(edit.from, edit.from)
      return
    }
  }
  emit("update:modelValue", el.value)
  afterInput(e as InputEvent)
}

/* ── completions ── */
const completeWanted = ref(false)
const compOpen = ref(false)
const compItems = shallowRef<CodeCompletion[]>([])
const compActive = ref(0)
/* Where the word being completed starts: the list follows the caret while it stays in that word. */
let session: { start: number; line: number; column: number } | null = null
let seq = 0
let compTimer: ReturnType<typeof setTimeout> | undefined
/* A little after the keystroke, so a quick burst asks once. */
const COMPLETE_DELAY = 60

function closeCompletions() {
  seq++
  clearTimeout(compTimer)
  compOpen.value = false
  session = null
}

function scheduleCompletions(explicit: boolean) {
  clearTimeout(compTimer)
  compTimer = setTimeout(() => void queryCompletions(explicit), explicit ? 0 : COMPLETE_DELAY)
}

async function queryCompletions(explicit: boolean) {
  const el = editorEl.value
  const source = props.completions
  if (!el || !source || el.selectionStart !== el.selectionEnd) return closeCompletions()
  const cursor = cursorAt(el.value, el.selectionEnd)
  const typed = wordBefore(cursor.lineText, cursor.column)
  // Typing outside a word (a space, a colon) ends the list; Ctrl+Space asks anywhere.
  if (!explicit && !typed && !(session && session.start === cursor.offset)) return closeCompletions()
  session = { start: cursor.offset - typed, line: cursor.line, column: cursor.column - typed }
  const id = ++seq
  let found: CodeCompletion[]
  try {
    found = await source(cursor)
  } catch {
    found = []
  }
  // A newer question, or the text or caret moved on while this one was out.
  if (id !== seq || el.value !== cursor.text || el.selectionEnd !== cursor.offset) return
  const items = filterCompletions(found, cursor)
  if (!items.length) return closeCompletions()
  const kept = compItems.value[compActive.value]
  compItems.value = items
  compActive.value = Math.max(0, kept ? items.findIndex((i) => i.label === kept.label && i.kind === kept.kind) : 0)
  completeWanted.value = true
  compOpen.value = true
}

function completionRect(): DOMRect | null {
  return session ? columnRect(session.line, session.column) : null
}

function acceptCompletion(index: number) {
  const el = editorEl.value
  const item = compItems.value[index]
  if (!el || !item) return
  const edit = completionEdit(cursorAt(el.value, el.selectionEnd), item)
  closeCompletions()
  if (refuse(el.value, edit)) return
  emit("update:modelValue", applyEdit(el.value, edit))
  emit("complete", item)
  const caret = edit.from + edit.insert.length
  void nextTick(() => {
    el.setSelectionRange(caret, caret)
    el.focus()
  })
}

function afterInput(e: InputEvent) {
  hideTip()
  if (!props.completions) return
  const last = e.data?.slice(-1)
  if (compOpen.value || session) scheduleCompletions(false)
  else if (e.inputType === "insertText" && isWordChar(last)) scheduleCompletions(false)
}

function moveActive(to: number) {
  const n = compItems.value.length
  if (n) compActive.value = ((to % n) + n) % n
}

const PAGE = 7
function onEditorKeydown(e: KeyboardEvent) {
  if (compOpen.value) {
    const n = compItems.value.length
    const at = compActive.value
    const handled =
      e.key === "ArrowDown" ? (moveActive(at + 1), true)
      : e.key === "ArrowUp" ? (moveActive(at - 1), true)
      : e.key === "PageDown" ? ((compActive.value = Math.min(n - 1, at + PAGE)), true)
      : e.key === "PageUp" ? ((compActive.value = Math.max(0, at - PAGE)), true)
      : e.key === "Home" && !e.shiftKey ? ((compActive.value = 0), true)
      : e.key === "End" && !e.shiftKey ? ((compActive.value = n - 1), true)
      : (e.key === "Enter" || e.key === "Tab") && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey ? (acceptCompletion(at), true)
      : e.key === "Escape" ? (closeCompletions(), true)
      : false
    if (handled) {
      e.preventDefault()
      e.stopPropagation()
    }
    return
  }
  // Ctrl+I as well, as in VS Code: on many Linux desktops Ctrl+Space switches the keyboard layout and never reaches the page.
  if (props.completions && (matchesCombo(e, "Ctrl+Space") || matchesCombo(e, "Ctrl+I"))) {
    e.preventDefault()
    hideTip()
    scheduleCompletions(true)
    return
  }
  if (props.hover && matchesCombo(e, "Alt+F1")) {
    e.preventDefault()
    hoverAtCaret()
    return
  }
  // Tab steps into an open tip's link or action, Shift+Tab inside it comes back.
  if (e.key === "Tab" && !e.shiftKey && tip.value && (tip.value.href || tip.value.action) && tipRef.value?.focus()) e.preventDefault()
}

/* The caret moved (arrows, a click): the list and caret-bound tips follow it or go. */
function onCaretMove() {
  const el = editorEl.value
  if (!el) return
  const caret = el.selectionStart
  if (session) {
    const at = cursorAt(el.value, caret)
    if (el.selectionStart !== el.selectionEnd || caret < session.start || caret - wordBefore(at.lineText, at.column) !== session.start) closeCompletions()
  }
  if (tip.value?.caret !== undefined && tip.value.caret !== caret) hideTip()
}

function onEditorBlur(e: FocusEvent) {
  closeCompletions()
  const into = e.relatedTarget as Element | null
  if (into?.closest?.("[data-lp-code-tip]")) return
  if (tip.value?.caret !== undefined) hideTip()
}

/* ── hover tips ── */
const HOVER_DELAY = 350
const HIDE_GRACE = 150
let hoverTimer: ReturnType<typeof setTimeout> | undefined
let hideTimer: ReturnType<typeof setTimeout> | undefined
let hoverKey = ""

function hoverFor(source: string, offset: number, word: { from: number; to: number; word: string }): Tip | null {
  const answer = props.hover?.({ ...cursorAt(source, offset), word: word.word })
  if (!answer) return null
  const start = cursorAt(source, word.from)
  return {
    kind: "hover",
    at: () => columnRect(start.line, start.column, word.to - word.from),
    title: answer.title,
    body: answer.body,
    href: answer.href,
    hrefLabel: answer.hrefLabel ?? text.value.learnMore,
  }
}

function hoverAtCaret() {
  const el = editorEl.value
  if (!el) return
  const word = wordAt(el.value, el.selectionStart)
  const next = word && hoverFor(el.value, el.selectionStart, word)
  if (next) showTip({ ...next, caret: el.selectionStart })
}

function scheduleHide() {
  clearTimeout(hoverTimer)
  hoverKey = ""
  if (tip.value?.kind !== "hover" && tip.value?.kind !== "lock") return
  if (tip.value.caret !== undefined) return
  clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    if (tip.value?.caret !== undefined) return
    hideTip("hover")
    hideTip("lock")
  }, HIDE_GRACE)
}

function onBodyPointerMove(e: PointerEvent) {
  if (e.pointerType === "touch" || (!props.hover && !props.lockedLines?.length)) return
  if (tip.value?.caret !== undefined || compOpen.value) return
  const p = pointAt(e.clientX, e.clientY)
  if (!p) return scheduleHide()
  const lock = lockedMap.value.get(p.line)
  let key = ""
  let make: (() => Tip | null) | null = null
  if (p.gutter && lock) {
    key = `lock:${p.line}`
    make = () => ({ kind: "lock", at: () => columnRect(p.line, 0), title: text.value.lockedLine, body: lock.reason, action: lock.action })
  } else if (props.hover && !p.gutter && p.column < (rawLines.value[p.line]?.length ?? 0)) {
    const source = code.value
    const offset = lineStart(source, p.line) + p.column
    const word = wordAt(source, offset)
    if (word && offset < word.to) {
      key = `word:${word.from}`
      make = () => hoverFor(source, offset, word)
    }
  }
  if (!make) return scheduleHide()
  clearTimeout(hideTimer)
  if (key === hoverKey) return
  hoverKey = key
  clearTimeout(hoverTimer)
  const build = make
  // Moving from one word to the next while a tip shows updates it at once.
  const delay = tip.value ? 0 : HOVER_DELAY
  hoverTimer = setTimeout(() => {
    const next = build()
    if (next) showTip(next)
    else hideTip("hover")
  }, delay)
}


function onTipEnter() {
  clearTimeout(hideTimer)
}

function onTipBack(close: boolean) {
  if (close) hideTip()
  editorEl.value?.focus()
}

function onRootKeydown(e: KeyboardEvent) {
  if (e.key === "Escape" && tip.value && !e.defaultPrevented) {
    hideTip()
    e.preventDefault()
    e.stopPropagation()
  }
}

onBeforeUnmount(() => {
  clearTimeout(compTimer)
  clearTimeout(hoverTimer)
  clearTimeout(hideTimer)
})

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
    line: "relative block min-h-[1.4em] transition-colors duration-(--duration-fast) ease-(--ease-emphasized) data-[locked]:bg-ink/[0.045]",
    gutter: "mr-3 inline-block w-7 select-none text-right text-muted/60",
    fold: "lp-fold-toggle flex w-full items-center gap-1.5 rounded-small px-1 py-0.5 text-left text-muted outline-none transition-colors duration-[var(--duration-fast)] hover:text-ink focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    locked: "pointer-events-none absolute -left-2.5 top-[calc(0.5lh-5px)] text-muted",
    completions: "fixed left-0 top-0 z-(--z-popover) flex max-w-[calc(100vw-1rem)] overflow-hidden font-sans",
    completion: "min-w-0",
    docs: "max-h-[calc(8*1.75rem+0.5rem)] overflow-y-auto border-line px-3 py-2 text-xs whitespace-pre-line text-muted-strong",
    tip: "fixed left-0 top-0 z-(--z-tooltip) max-w-[min(22rem,90vw)] px-2.5 py-1.5 font-sans text-xs text-ink",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

// One line of code, plain or inside a fold. Built without a template so no
// whitespace can reach the <pre> it renders into.
const CodeLine: FunctionalComponent<{ n: number }> = ({ n }) =>
  h("span", { class: ui.value.line, "data-part": "line", "data-line": n, "data-locked": lockedMap.value.has(n - 1) ? "" : undefined }, [
    lockedMap.value.has(n - 1)
      ? h(LpIcon, { name: "lucide:lock", size: 10, class: ui.value.locked, "data-part": "locked", "aria-hidden": "true" })
      : null,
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
    @contextmenu="host.onContextMenu"
    @keydown="onRootKeydown">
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
      @pointermove="onBodyPointerMove"
      @pointerleave="scheduleHide"
    >
      <!-- Editable overlay: only when unlocked and there are no folds. -->
      <textarea
        v-if="!locked && !hasFolds"
        ref="editorEl"
        :value="code"
        spellcheck="false"
        :aria-label="title || text.editor"
        data-part="editor"
        :class="[ui.editor, wrapped ? 'whitespace-pre-wrap break-words' : 'whitespace-pre', lineNumbers ? 'pl-13' : '']"
        :aria-autocomplete="completions ? 'list' : undefined"
        :aria-haspopup="completions ? 'listbox' : undefined"
        :aria-controls="compOpen ? listId : undefined"
        :aria-activedescendant="compOpen ? `${listId}-${compActive}` : undefined"
        :aria-describedby="tip && tip.caret !== undefined ? tipId : undefined"
        @beforeinput="onBeforeInput"
        @input="onInput"
        @compositionstart="onCompositionStart"
        @compositionend="onCompositionEnd"
        @keydown="onEditorKeydown"
        @keyup="onCaretMove"
        @pointerup="onCaretMove"
        @blur="onEditorBlur"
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
    <!-- The editing aids, each loaded the first time it is wanted. -->
    <CodeCompletions
      v-if="completeWanted"
      :id="listId"
      :open="compOpen"
      :items="compItems"
      :active="compActive"
      :rect="completionRect"
      :label="text.suggestions"
      :deprecated="text.deprecated"
      :ui="{ completions: ui.completions, completion: ui.completion, docs: ui.docs }"
      @activate="(i: number) => (compActive = i)"
      @pick="acceptCompletion"
    />
    <CodeTip
      v-if="tipWanted"
      :id="tipId"
      ref="tipRef"
      :open="!!tip"
      :rect="() => tip?.at() ?? null"
      :title="tip?.title"
      :body="tip?.body ?? ''"
      :href="tip?.href"
      :href-label="tip?.hrefLabel"
      :action="tip?.action"
      :locked="tip?.kind !== 'hover'"
      :role="tip?.kind === 'refusal' ? 'status' : 'tooltip'"
      :ui="ui.tip"
      @pointerenter="onTipEnter"
      @pointerleave="scheduleHide"
      @back="onTipBack"
    />
  </div>
</template>
