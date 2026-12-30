<script setup lang="ts">
/*
 * LpLogViewer's bar above the stream: the search box with its match count and
 * steps, the level chips and, with `tools`, the pattern toggle, folding,
 * copy, download and the source chips, or the ones the app keeps there with the
 * rest under "More". The viewer holds every state; the bar edits it through its
 * models.
 *
 * The icons are one group, the app's own (`#actions`) among them. Where the
 * viewer is too narrow for the search and all of them, the group goes to the
 * next line whole and the search takes its own; the chips follow. The width of
 * the viewer decides, not the window's, since the lines simply wrap. When they
 * do, what moved slides from where it was and the bar's height eases.
 */
import { computed, ref } from "vue"
import LpDropdownMenu, { type MenuItem } from "./LpDropdownMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpInput from "./LpInput.vue"
import LpShift from "./LpShift.vue"
import { animateOnce } from "../composables/animateOnce"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import { useResizeObserver } from "../composables/useResizeObserver"
import { nodeWindow } from "../composables/useView"
import { logLevelLook } from "./logFormat"
import type { LogLevel, LogTool, LogTools, LogViewerLabels } from "./logViewerTypes"

const props = defineProps<{
  text: LogViewerLabels
  /** The term in effect, which the match count is about. */
  term: string
  matchLabel: string
  hasMatches: boolean
  presentLevels: LogLevel[]
  levelCounts: Map<LogLevel, number>
  presentSources: string[]
  tools: boolean | LogTools
  /** Some line was typed by the user: the toggle that hides them is worth showing. */
  hasInput?: boolean
}>()

const query = defineModel<string>("query", { required: true })
const levels = defineModel<LogLevel[]>("levels", { required: true })
const sources = defineModel<string[]>("sources", { required: true })
const regex = defineModel<boolean>("regex", { required: true })
const grouped = defineModel<boolean>("grouped", { required: true })
const hideInput = defineModel<boolean>("hideInput", { default: false })

const emit = defineEmits<{
  (e: "step", direction: 1 | -1): void
  (e: "copy"): void
  (e: "download"): void
}>()

defineSlots<{ actions?: () => unknown }>()

const searchEl = ref<InstanceType<typeof LpInput> | null>(null)

/* Where each part of the bar was, to slide it from there when the lines break differently. */
const barEl = ref<HTMLElement | null>(null)
let places = new Map<HTMLElement, { x: number; y: number; w: number }>()
useResizeObserver(barEl, (_, el) => {
  const view = nodeWindow(el)
  const parts = [...el.children] as HTMLElement[]
  const now = new Map(parts.map((part) => [part, { x: part.offsetLeft, y: part.offsetTop, w: part.offsetWidth }]))
  const was = places
  places = now
  // The first line is not centred on the same height in both layouts, hence more than a pixel or two.
  const moved = parts.filter((part) => was.has(part) && Math.abs(was.get(part)!.y - now.get(part)!.y) > 12)
  if (!moved.length || prefersReducedMotion(view)) return
  const timing = { duration: durationToken("duration-medium", 260, el.ownerDocument), easing: easingToken("ease-emphasized", undefined, el.ownerDocument) }
  for (const part of moved) {
    const from = was.get(part)!
    const to = now.get(part)!
    animateOnce(part, [{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)`, opacity: 0.2 }, { transform: "none", opacity: 1 }], timing)
  }
  // A margin eases the search's width without having a say in where the lines break.
  const search = parts[0]!
  const grown = now.get(search)!.w - (was.get(search) ?? now.get(search)!).w
  if (Math.abs(grown) > 1) animateOnce(search, [{ marginInlineEnd: `${grown}px` }, { marginInlineEnd: "0px" }], timing)
})

/* On a finger the button itself is 40px, not only the area around it: areas of neighbours this close would overlap. */
const BUTTON =
  "inline-grid min-h-[22px] min-w-[22px] shrink-0 place-items-center rounded-xs outline-none lp-state focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 [@media(hover:none)_and_(pointer:coarse)]:size-10"
const CHIP =
  "lp-tap rounded-pill border px-2 py-0.5 text-[10px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring"
const CHIPS = "flex flex-wrap items-center gap-1 [@media(hover:none)_and_(pointer:coarse)]:gap-y-4"
const shade = (on: boolean) => (on ? "bg-surface-soft text-ink" : "text-muted hover:text-ink")

function onSearchKeydown(event: KeyboardEvent) {
  if (event.isComposing) return
  if (event.key === "Enter") {
    event.preventDefault()
    emit("step", event.shiftKey ? -1 : 1)
  } else if (event.key === "Escape" && query.value) {
    event.preventDefault()
    event.stopPropagation()
    query.value = ""
  }
}

function toggleSource(source: string) {
  sources.value = sources.value.includes(source)
    ? sources.value.filter((s) => s !== source)
    : [...sources.value, source]
}

function toggleLevel(level: LogLevel) {
  levels.value = levels.value.includes(level)
    ? levels.value.filter((l) => l !== level)
    : [...levels.value, level]
}

interface Tool {
  id: LogTool
  label: string
  /** The pattern toggle has none: it is written as ".*". */
  icon?: string
  /** A toggle's state; left out for an action. */
  on?: boolean
  run: () => void
}
const ALL: readonly LogTool[] = ["regex", "group", "input", "copy", "download", "sources"]
const placed = computed(() => {
  if (typeof props.tools === "boolean") return { bar: props.tools ? ALL : [], more: [] }
  const { bar = [], more = [] } = props.tools
  return { bar, more: more.filter((tool) => !bar.includes(tool)) }
})
const every = computed<Partial<Record<LogTool, Tool>>>(() => ({
  regex: { id: "regex", label: props.text.regex, on: regex.value, run: () => (regex.value = !regex.value) },
  group: { id: "group", label: props.text.groupRepeats, icon: "lucide:layers", on: grouped.value, run: () => (grouped.value = !grouped.value) },
  input: props.hasInput ? { id: "input", label: props.text.hideInput, icon: "lucide:square-chevron-right", on: hideInput.value, run: () => (hideInput.value = !hideInput.value) } : undefined,
  copy: { id: "copy", label: props.text.copySelection, icon: "lucide:copy", run: () => emit("copy") },
  download: { id: "download", label: props.text.download, icon: "lucide:download", run: () => emit("download") },
}))
const toolsOf = (ids: readonly LogTool[]) => ids.flatMap((id) => every.value[id] ?? [])
const barTools = computed(() => toolsOf(placed.value.bar))
const moreItems = computed<MenuItem[]>(() =>
  placed.value.more.flatMap((id): MenuItem[] => {
    if (id === "sources") {
      if (props.presentSources.length < 2) return []
      return [{ label: props.text.sources, icon: "lucide:list-filter", children: props.presentSources.map((source) => ({ label: source, checked: sources.value.includes(source), onSelect: () => toggleSource(source) })) }]
    }
    return toolsOf([id]).map((tool) => ({ label: tool.label, icon: tool.icon ?? "lucide:regex", checked: tool.on, onSelect: tool.run }))
  }),
)
const moreOn = computed(() => placed.value.more.some((id) => (id === "sources" ? sources.value.length > 0 : every.value[id]?.on)))

defineExpose({ focus: () => searchEl.value?.focus() })
</script>

<template>
  <LpShift axis="height">
    <div ref="barEl" class="relative flex flex-wrap items-center gap-2 border-b border-line px-2 py-1.5 font-sans" data-part="toolbar">
      <div class="min-w-0 flex-[1_1_12rem]">
        <LpInput
          ref="searchEl"
          v-model="query"
          type="search"
          size="sm"
          icon="lucide:search"
          clearable
          :aria-label="text.search"
          :placeholder="text.search"
          :labels="{ clear: text.clearSearch }"
          @keydown="onSearchKeydown"
        >
          <template #trailing>
            <span v-if="term" class="shrink-0 text-[11px] tabular-nums text-muted" aria-live="polite">{{ matchLabel }}</span>
          </template>
        </LpInput>
      </div>

      <div class="flex max-w-full flex-wrap items-center gap-x-1 [@media(hover:none)_and_(pointer:coarse)]:gap-x-0" data-lp-log-tools>
        <button type="button" :class="[BUTTON, 'text-muted hover:text-ink']" :aria-label="text.previousMatch" :disabled="!hasMatches" @click="emit('step', -1)">
          <LpIcon name="lucide:chevron-up" :size="14" />
        </button>
        <button type="button" :class="[BUTTON, 'text-muted hover:text-ink']" :aria-label="text.nextMatch" :disabled="!hasMatches" @click="emit('step', 1)">
          <LpIcon name="lucide:chevron-down" :size="14" />
        </button>
        <template v-for="tool in barTools" :key="tool.id">
          <button type="button" :class="[BUTTON, tool.on === undefined ? 'text-muted hover:text-ink' : shade(tool.on), !tool.icon && 'font-mono text-[11px]']" :aria-label="tool.label" :title="tool.label" :aria-pressed="tool.on" @click="tool.run">
            <LpIcon v-if="tool.icon" :name="tool.icon" :size="14" /><template v-else>.*</template>
          </button>
        </template>
        <LpDropdownMenu v-if="moreItems.length" :items="moreItems" align="end">
          <template #trigger>
            <!-- Lit while something under it narrows the log: a filter nobody sees reads as lost lines. -->
            <button type="button" :class="[BUTTON, shade(moreOn), 'relative']" :aria-label="text.moreTools" :title="text.moreTools">
              <LpIcon name="lucide:ellipsis" :size="14" />
              <span v-if="moreOn" class="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-brand" data-part="more-on" aria-hidden="true" />
            </button>
          </template>
        </LpDropdownMenu>
        <slot name="actions" />
      </div>

      <div v-if="presentLevels.length > 1" role="group" :aria-label="text.levels" :class="CHIPS">
        <button
          v-for="level in presentLevels"
          :key="level"
          type="button"
          class="flex items-center gap-1 font-semibold uppercase tracking-[0.06em]"
          :class="[CHIP, levels.includes(level) ? 'border-line-strong bg-surface-soft text-ink' : 'border-line text-muted hover:text-ink']"
          :aria-pressed="levels.includes(level)"
          @click="toggleLevel(level)"
        >
          <span class="size-1.5 rounded-full" :class="logLevelLook(level).dot" aria-hidden="true" />
          {{ text[level] ?? level }}
          <span class="font-normal tabular-nums text-muted">{{ levelCounts.get(level) ?? 0 }}</span>
        </button>
      </div>
      <div v-if="placed.bar.includes('sources') && presentSources.length > 1" role="group" :aria-label="text.sources" :class="CHIPS">
        <button
          v-for="source in presentSources"
          :key="source"
          type="button"
          :class="[CHIP, sources.includes(source) ? 'border-line-strong bg-surface-soft text-ink' : 'border-line text-muted hover:text-ink']"
          :aria-pressed="sources.includes(source)"
          @click="toggleSource(source)"
        >{{ source }}</button>
      </div>
    </div>
  </LpShift>
</template>
