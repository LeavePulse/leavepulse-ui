<script setup lang="ts">
/*
 * LpLogViewer's bar above the stream: the search box with its match count and
 * steps, the level chips and, with `tools`, the pattern toggle, folding,
 * copy, download and the source chips. The viewer holds every state; the bar
 * edits it through its models.
 *
 * The icons are one group, the app's own (`#actions`) among them. Where the
 * viewer is too narrow for the search and all of them, the group goes to the
 * next line whole and the search takes its own; the chips follow. The width of
 * the viewer decides, not the window's, since the lines simply wrap. When they
 * do, what moved slides from where it was and the bar's height eases.
 */
import { ref } from "vue"
import LpIcon from "./LpIcon.vue"
import LpInput from "./LpInput.vue"
import LpShift from "./LpShift.vue"
import { animateOnce } from "../composables/animateOnce"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import { useResizeObserver } from "../composables/useResizeObserver"
import { nodeWindow } from "../composables/useView"
import { logLevelLook } from "./logFormat"
import type { LogLevel, LogViewerLabels } from "./logViewerTypes"

defineProps<{
  text: LogViewerLabels
  /** The term in effect, which the match count is about. */
  term: string
  matchLabel: string
  hasMatches: boolean
  presentLevels: LogLevel[]
  levelCounts: Map<LogLevel, number>
  presentSources: string[]
  tools: boolean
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
        <template v-if="tools">
          <button type="button" :class="[BUTTON, shade(regex), 'font-mono text-[11px]']" :aria-label="text.regex" :aria-pressed="regex" @click="regex = !regex">.*</button>
          <button type="button" :class="[BUTTON, shade(grouped)]" :aria-label="text.groupRepeats" :aria-pressed="grouped" @click="grouped = !grouped">
            <LpIcon name="lucide:layers" :size="14" />
          </button>
          <button v-if="hasInput" type="button" :class="[BUTTON, shade(hideInput)]" :aria-label="text.hideInput" :title="text.hideInput" :aria-pressed="hideInput" @click="hideInput = !hideInput">
            <LpIcon name="lucide:square-chevron-right" :size="14" />
          </button>
          <button type="button" :class="[BUTTON, 'text-muted hover:text-ink']" :aria-label="text.copySelection" @click="emit('copy')">
            <LpIcon name="lucide:copy" :size="14" />
          </button>
          <button type="button" :class="[BUTTON, 'text-muted hover:text-ink']" :aria-label="text.download" @click="emit('download')">
            <LpIcon name="lucide:download" :size="14" />
          </button>
        </template>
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
          <span class="size-1.5 rounded-full" :class="logLevelLook(level).rail" aria-hidden="true" />
          {{ level }}
          <span class="font-normal tabular-nums text-muted">{{ levelCounts.get(level) ?? 0 }}</span>
        </button>
      </div>
      <div v-if="tools && presentSources.length > 1" role="group" :aria-label="text.sources" :class="CHIPS">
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
