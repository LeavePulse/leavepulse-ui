<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpContextMeter. */
export type ContextMeterLabels = {
  /** The meter's name when no `label` is given. */
  title: string
  /** Under the big number. `{limit}` is the window's size. */
  of: string
  /** What a screen reader hears for the meter. `{used}`, `{limit}`, `{percent}`. */
  reading: string
  /** The right-click menu: copy the breakdown as text. */
  copy: string
}
</script>

<script setup lang="ts">
/*
 * How full an AI chat's context window is, and with what: a field of dots,
 * one per `per` tokens (20 × 10 by default), where each kind of content
 * (system prompt, tools, messages, files) fills its own band in its own tone.
 * Or the same as one bar (`variant="bar"`).
 *
 *   <LpContextMeter :parts="[{ label: 'System', value: 4200, tone: 'neutral' }, …]" :limit="200000" />
 *
 * - The big number is the tokens used. When it changes, only the changed
 *   digits pop in (LpNumberFlow `motion="pop"`): from below as it grows, from
 *   above as it shrinks, one beat apart, out of a slight blur.
 * - A legend of chips names each kind and its tokens. Pointing at a chip or a
 *   dot lights that kind and the rest fall back; the legend is one Tab stop,
 *   ← → walk it and the focused chip lights its kind too.
 * - After a compaction (a kind shrinks), the dots that change colour do so in
 *   a ripple along the field, each a little after the one before (the whole
 *   ripple starts within --duration-medium), and the bands after it close up.
 * - Right-click (or Shift+F10 / the menu key on a legend chip, or on the
 *   meter itself when the legend is hidden) copies the breakdown as text.
 * - To a screen reader: a meter with "84,200 of 200,000 tokens (42%)", then
 *   the legend as a list.
 */
import { computed, ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useClipboard } from "../composables/useClipboard"
import { formatNumber } from "./format"
import { quotaSegments } from "./quota"
import { toneColor } from "./tone"
import type { SharePart } from "./LpShareBar.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpNumberFlow from "./LpNumberFlow.vue"
import LpCollapse from "./LpCollapse.vue"
import StackedBar from "./StackedBar.vue"
import { mergeClass } from "../composables/useMergedClass"

type Part = "root" | "header" | "value" | "caption" | "field" | "dot" | "legend"

const props = withDefaults(
  defineProps<{
    /** What fills the window, in order: each kind's tokens and its tone (a tone name or any CSS colour; unset takes the chart palette). */
    parts: SharePart[]
    /** The window's size in tokens. Default: one dot per `per` tokens, `cols` × `rows` dots. */
    limit?: number
    /** Tokens per dot. Default 1000, or the limit spread over the dots when `limit` is given. */
    per?: number
    /** Dots across, 4..40. */
    cols?: number
    /** Rows of dots, 1..20. */
    rows?: number
    /** A field of dots, or one bar. */
    variant?: "dots" | "bar"
    /** The meter's name, read first (default "Context"). */
    label?: string
    /** How a token count is written in the legend and the caption. */
    format?: (tokens: number) => string
    hideLegend?: boolean
    labels?: Partial<ContextMeterLabels>
    ui?: UiOverrides<Part>
  }>(),
  { cols: 20, rows: 10, variant: "dots", hideLegend: false },
)

const text = useLabels<ContextMeterLabels>(
  "contextMeter",
  { title: "Context", of: "of {limit} tokens", reading: "{used} of {limit} tokens ({percent})", copy: "Copy breakdown" },
  () => props.labels,
)
const locale = useLocale()
const fmt = (v: number) => (props.format ? props.format(v) : formatNumber(v, locale.value, { maximumFractionDigits: 0 }))

const dots = computed(() => Math.max(1, Math.round(props.cols)) * Math.max(1, Math.round(props.rows)))
const per = computed(() => Math.max(1, props.per ?? (props.limit ? props.limit / dots.value : 1000)))
const limit = computed(() => props.limit ?? dots.value * per.value)
const used = computed(() => props.parts.reduce((sum, p) => sum + Math.max(0, p.value), 0))
const percent = computed(() => formatNumber(limit.value > 0 ? used.value / limit.value : 0, locale.value, { style: "percent", maximumFractionDigits: 0 }))

const segments = computed(
  () => quotaSegments(props.parts.map((p) => ({ label: p.label, value: p.value, color: p.tone ? toneColor(p.tone) : undefined })), limit.value).segments,
)

/*
 * Which kind each dot shows (-1: empty). The bands are laid end to end from
 * the running total, so a kind that shrinks pulls every later band back
 * along the field. Any kind with tokens keeps at least one dot.
 */
/* Over the window: the content no longer fits the field, so it is spread over all of it, every kind still in its share. */
const over = computed(() => used.value > limit.value)
const fill = computed(() => (over.value ? used.value / dots.value : per.value))
const kinds = computed(() => {
  const out = new Array<number>(dots.value).fill(-1)
  let end = 0
  let total = 0
  segments.value.forEach((seg, i) => {
    total += Math.max(0, seg.value)
    const start = end
    end = Math.min(dots.value, Math.max(start + (seg.value > 0 ? 1 : 0), Math.round(total / fill.value)))
    for (let d = start; d < end; d++) out[d] = i
  })
  return out
})

/*
 * The ripple: the dots that change colour are given delays growing along the
 * index, the first at once and the last at --duration-medium, so a
 * compaction reads as the field closing up from where it shrank.
 */
const delays = ref<number[]>([])
watch(kinds, (now, was) => {
  const changed: number[] = []
  now.forEach((k, i) => k !== was?.[i] && changed.push(i))
  const first = changed[0] ?? 0
  const span = Math.max(1, (changed.at(-1) ?? 0) - first)
  const next = new Array<number>(now.length).fill(0)
  for (const i of changed) next[i] = (i - first) / span
  delays.value = next
})

const lit = ref<number | null>(null)
const dotStyle = (i: number) => {
  const k = kinds.value[i]!
  return {
    backgroundColor: k >= 0 ? segments.value[k]!.color : undefined,
    // Colour on the ripple's delay; the hover fall-back answers at once.
    transitionDelay: `calc(var(--duration-medium) * ${(delays.value[i] ?? 0).toFixed(3)}), 0s`,
    opacity: lit.value !== null && k !== lit.value ? 0.3 : 1,
  }
}

const reading = computed(() =>
  text.value.reading.replace("{used}", fmt(used.value)).replace("{limit}", fmt(limit.value)).replace("{percent}", percent.value),
)

const clipboard = useClipboard()
const menu = computed<ContextMenuItemDef[]>(() => [
  {
    label: text.value.copy,
    icon: "lucide:copy",
    onSelect: () => void clipboard.copy([reading.value, ...segments.value.map((s) => `${s.label}: ${fmt(s.value)}`)].join("\n")),
  },
])

const ui = useUi<Part>(
  "contextMeter",
  () => ({
    root: "",
    header: "mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5",
    value: "font-mono text-3xl font-semibold tabular-nums text-ink",
    caption: "text-xs text-muted",
    field: "grid w-max max-w-full gap-[3px]",
    dot: "size-[11px] rounded-[2px] bg-surface-soft transition-[background-color,opacity] ease-(--ease-emphasized) [transition-duration:var(--duration-fast),var(--duration-medium)] motion-reduce:transition-none",
    legend: "mt-3",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => `flex w-full min-w-0 flex-col ${ui.value.root}`)
</script>

<template>
  <LpContextMenu :items="menu" :title="label ?? text.title">
    <div v-bind="rest" :class="rootClass" role="group" :aria-label="label ?? text.title" data-lp-context-meter>
      <div :class="ui.header" data-part="header">
        <LpNumberFlow :value="used" grouped motion="pop" :format="format" :animate-on-mount="false" :class="ui.value" aria-hidden="true" data-part="value" />
        <span :class="over ? mergeClass(ui.caption, 'font-medium text-danger') : ui.caption" :data-over="over || undefined" aria-hidden="true" data-part="caption">{{ text.of.replace("{limit}", fmt(limit)) }} · {{ percent }}</span>
      </div>
      <!-- The meter itself. Its children are presentational to a screen
           reader, so the legend stays outside it. -->
      <!-- With the legend there, its chips are the Tab stop the menu key is
           pressed on; without one the meter itself takes the stop. -->
      <div
        role="meter"
        :tabindex="hideLegend || !segments.length ? 0 : undefined"
        class="rounded-inner outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        :aria-label="label ?? text.title"
        aria-valuemin="0"
        :aria-valuemax="limit"
        :aria-valuenow="Math.min(used, limit)"
        :aria-valuetext="reading"
        @pointerleave="lit = null"
      >
        <div
          v-if="variant === 'dots'"
          :class="ui.field"
          :style="{ gridTemplateColumns: `repeat(${Math.max(1, Math.round(cols))}, 11px)` }"
          :data-over="over || undefined"
          data-part="field"
        >
          <span
            v-for="(k, i) in kinds"
            :key="i"
            :class="ui.dot"
            :style="dotStyle(i)"
            :data-kind="k >= 0 ? k : undefined"
            data-part="dot"
            @pointerenter="lit = k >= 0 ? k : null"
          />
        </div>
        <StackedBar v-else v-model:lit="lit" :segments="segments" :format="fmt" :legend="false" tall />
      </div>
      <!-- Folds away rather than vanishing when hideLegend flips; its margin is inside the fold, so nothing jumps at the end. -->
      <LpCollapse :open="!hideLegend">
        <div :class="ui.legend" data-part="legend">
          <StackedBar v-model:lit="lit" :segments="segments" :format="fmt" :bar="false" keys />
        </div>
      </LpCollapse>
    </div>
  </LpContextMenu>
</template>
