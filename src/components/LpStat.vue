<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The stat's parts, for its `ui` prop, `lpConfig({ ui: { stat } })` and `[data-part]` CSS. */
export type StatPart = "root" | "header" | "icon" | "label" | "row" | "value" | "delta" | "trend" | "hint"
</script>

<script setup lang="ts">
// Stat tile: dot + caps label, big mono value, optional delta/trend badge and a
// subtitle. A product pattern, fully token-driven — re-skins with the theme.
import { deltaDirection, deltaTone, formatDelta } from "./delta"
import { useLocale } from "../composables/useLocale"
import { computed, getCurrentInstance, inject, ref } from "vue"
import { STAT_GROUP } from "./statGroup"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { compactNumber, formatNumber } from "./format"
import LpIcon from "./LpIcon.vue"
import LpNumberFlow from "./LpNumberFlow.vue"
import LpSkeleton from "./LpSkeleton.vue"
import LpStatus from "./LpStatus.vue"
import { useFitScale } from "../composables/useFitScale"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { TONES, toneOf, type ToneName } from "./tone"
import { useLinkComponent } from "../composables/useLpConfig"
import { resolveLink, type LinkTarget } from "./link"
import PressSurface from "./PressSurface.vue"

const props = withDefaults(
  defineProps<{
    label: string
    /**
     * A string is printed as given; a NUMBER counts to its new value on
     * LpNumberFlow's digit wheels. A tile on a live dashboard is the one place
     * a figure changes while somebody is looking at it, and a value that cuts
     * from 41 to 43 says nothing about which way it moved.
     */
    value: string | number
    /** Formatting for a numeric `value` — see LpNumberFlow. */
    compact?: boolean
    grouped?: boolean
    /**
     * Count up from zero when the tile first shows (the default), or show the
     * value outright: a report or a screenshot wants the figure, not the run.
     */
    animateOnMount?: boolean
    decimals?: number
    prefix?: string
    valueSuffix?: string
    hint?: string
    icon?: string
    online?: boolean
    /** Change vs. a previous period. Renders a coloured arrow + this text. A
     *  number is shown with a sign; a string is shown verbatim (e.g. "+12%"). */
    delta?: number | string
    /** Appended to a numeric delta, e.g. "%". Ignored for string deltas. */
    deltaSuffix?: string
    /** Trend direction. "auto" derives it from a numeric delta's sign. */
    trend?: "auto" | "up" | "down" | "flat"
    /** For metrics where down is good (latency, errors): swaps the colours so a
     *  downward trend reads as positive (action) and upward as danger. */
    invertTrend?: boolean
    /**
     * The figure is still on its way. The tile keeps its shape and every line
     * its height: the value and the delta pulse as blocks set in their own type
     * size, so the tile is exactly as tall loading as loaded and the row of
     * tiles does not move when the numbers land. A known label stays readable
     * (it names the tile, it is not data); an empty one pulses too.
     */
    loading?: boolean
    /**
     * Colour of the figure, from the kit's tones (`danger` for offenders,
     * `success`, `warning`…). Unset, it is ink. The delta keeps its own colour.
     */
    tone?: ToneName
    /** Size of the figure: `lg` (the tile's own, text-3xl), `md` or `sm` for a dense row. */
    size?: "sm" | "md" | "lg"
    /**
     * `plain` (the default outside a group): a caps label over a mono figure,
     * no surface of its own. `tile`: a block on the inset fill with the tile's
     * corner, the label in sentence case at 12px (icon beside it), the figure
     * at 28px in the UI font with tabular digits, the delta under the figure
     * and the hint under that. Inside an LpStatGroup the default is `tile`.
     */
    variant?: "plain" | "tile"
    /**
     * Classes per part: root, header (the label row), icon, label, row (the
     * figure's line), value (the figure), delta (the change beside it), trend
     * (the #trend slot's box), hint (the line under it).
     */
    ui?: UiOverrides<StatPart>
    /**
     * Right-click menu: Copy value (the figure as written), Copy with change
     * (the figure and the delta, when there is one), then `menuItems`. Default
     * on; false leaves the browser's own.
     */
    menu?: boolean
    /** The app's actions, below the copies. Given, the tile is also a Tab stop, so Shift+F10 reaches them. */
    menuItems?: ContextMenuItemDef[]
    /**
     * Router destination: the whole tile opens it (a count that leads to its
     * list). A `select` listener makes the tile a button instead (a count that
     * filters the list beside it). Links and buttons inside stay their own.
     */
    to?: LinkTarget
    /** Link URL: the whole tile opens it, as with `to`. */
    href?: string
    /** The tile's link opens in a new tab. */
    external?: boolean
    /** A pressable tile that is on now (the filter it applies is active): marked and announced as pressed. */
    pressed?: boolean
  }>(),
  { trend: "auto", decimals: 0, animateOnMount: true, size: "lg", menu: true, variant: undefined, pressed: undefined, external: false },
)

const emit = defineEmits<{
  /** The tile was pressed (a click, Enter or Space on it) and has no link. */
  (e: "select"): void
}>()

const linkComponent = useLinkComponent()
const link = computed(() => resolveLink(linkComponent.value, { to: props.to, href: props.href }))
const instance = getCurrentInstance()
const pressable = computed(() => !link.value && !!instance?.vnode.props?.onSelect)
const pressHost = computed(() => !!link.value || pressable.value)
const pressClass = computed(() =>
  pressHost.value
    ? [
        "lp-press-host relative isolate cursor-pointer transition-[background-color,box-shadow] duration-fast",
        props.pressed ? "shadow-[inset_0_0_0_1.5px_var(--color-brand)] bg-surface-soft" : "hover:bg-surface-soft",
        tile.value ? "" : "rounded-tile -m-2 p-2",
      ]
    : [],
)

const group = inject(STAT_GROUP, null)
const tile = computed(() => (props.variant ?? (group ? "tile" : "plain")) === "tile")

/* The figure's type, and the variable its fit to the tile scales from. */
const FIGURE_SIZE = {
  sm: { class: "text-lg", font: "var(--text-lg, 1.125rem)", line: "var(--text-lg--line-height, 1.55)" },
  md: { class: "text-2xl", font: "var(--text-2xl, 1.5rem)", line: "var(--text-2xl--line-height, 1.33)" },
  lg: { class: "text-3xl", font: "var(--text-3xl, 1.875rem)", line: "var(--text-3xl--line-height, 1.2)" },
} as const
const TILE_FIGURE = { class: "text-metric", font: "var(--text-metric, 1.75rem)", line: "var(--text-metric--line-height, 1.15)" } as const
const figureSize = computed(() => (tile.value && props.size === "lg" ? TILE_FIGURE : FIGURE_SIZE[props.size]))
const figureColor = computed(() => (props.tone ? TONES[toneOf(props.tone)].text : "text-ink"))

// One rule with LpDelta and a table cell (delta.ts): explicit wins; "auto" reads the delta, a "+5" string too.
const locale = useLocale()
const dir = computed(() => deltaDirection(props.delta, props.trend))

const trendIcon = computed(() =>
  dir.value === "up"
    ? "lucide:trending-up"
    : dir.value === "down"
      ? "lucide:trending-down"
      : "lucide:minus",
)

// up = good by default; invertTrend flips good/bad for "lower is better" metrics.
const trendColor = computed(() => TONES[deltaTone(dir.value, props.invertTrend)].text)

// Numeric delta gets an explicit sign; string deltas are shown as given.
const deltaText = computed(() => (props.delta == null ? "" : formatDelta(props.delta, props.deltaSuffix ?? "", locale.value)))

const showDelta = computed(() => props.delta != null)

/*
 * Read off the delta itself rather than taken as a prop: a change is quoted at
 * whatever precision it was measured (+2.4%, +12), and the tile's own
 * `decimals` describes the VALUE, which is a different quantity. Rounding
 * +0.4 to +0 would report no change at all.
 */
const deltaDecimals = computed(() => {
  if (typeof props.delta !== "number") return 0
  const [, fraction] = String(props.delta).split(".")
  return Math.min(fraction?.length ?? 0, 4)
})

/*
 * Placeholder and figure cross-fade in place. Both sit in the same line box, so
 * there is no size to ease, only the content: LpSwap's height tween would have
 * nothing to do, and its block wrapper would break the baseline row.
 */
const FADE = {
  mode: "out-in",
  enterFromClass: "opacity-0",
  enterActiveClass: "transition-opacity duration-fast ease-out motion-reduce:transition-none",
  leaveActiveClass: "transition-opacity duration-fast ease-in motion-reduce:transition-none",
  leaveToClass: "opacity-0",
} as const

/*
 * The figure never wraps, so on a narrow tile a long one ("200 h 23 min", a
 * word instead of a number) ran past the edge and was cut mid-letter. It now
 * shrinks to the tile's width, down to `FIT_MIN` of its size, and only past
 * that is it cut, with an ellipsis and the whole value on hover. The line box
 * keeps its height, so a row of tiles stays level whichever of them shrank.
 */
const FIT_MIN = 0.6
const row = ref<HTMLElement | null>(null)
const figure = ref<HTMLElement | null>(null)
const fit = useFitScale(row, figure, FIT_MIN)
const figureStyle = computed(() => {
  if (fit.scale.value >= 1) return undefined
  const { font, line } = figureSize.value
  return { fontSize: `calc(${font} * ${fit.scale.value})`, lineHeight: `calc(${font} * ${line})` }
})
const figureTitle = computed(() => (fit.clipped.value && !props.loading ? `${props.prefix ?? ""}${props.value}${props.valueSuffix ?? ""}` : undefined))

// A stat tile spaces its label and value on a fixed gap; a dense KPI row needs that tighter.
const ui = useUi<StatPart>(
  "stat",
  () =>
    tile.value
      ? {
          root: "flex h-full min-w-0 flex-col gap-1 rounded-tile bg-surface-inset p-4",
          header: "flex items-center gap-1.5",
          icon: "text-muted",
          label: "min-w-0 text-xs font-medium text-muted [overflow-wrap:anywhere]",
          row: "flex min-w-0 flex-col items-start gap-1",
          value: "max-w-full whitespace-nowrap font-semibold tabular-nums tracking-tight",
          delta: "inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-medium tabular-nums",
          trend: "mt-1 self-stretch",
          hint: "text-xs text-muted",
        }
      : {
          root: "flex flex-col gap-2",
          header: "flex items-center gap-2",
          icon: "text-muted",
          label: "min-w-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted [overflow-wrap:anywhere]",
          row: "flex min-w-0 flex-wrap items-baseline gap-x-2",
          value: "max-w-full whitespace-nowrap font-mono font-medium tracking-tight",
          delta: "inline-flex items-center gap-0.5 whitespace-nowrap text-sm font-medium tabular-nums",
          trend: "ml-3 self-center",
          hint: "text-sm text-muted",
        },
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

// The figure as the tile writes it, digits wheels aside.
function figureText(): string {
  const v = props.value
  const n =
    typeof v === "string"
      ? v
      : props.compact
        ? compactNumber(v)
        : formatNumber(v, locale.value, { minimumFractionDigits: props.decimals, maximumFractionDigits: props.decimals, useGrouping: !!props.grouped })
  return `${props.prefix ?? ""}${n}${props.valueSuffix ?? ""}`
}
const { host, tabindex, mark, ring } = useReadingMenu({
  yields: false,
  menu: () => props.menu && !props.loading,
  menuItems: () => props.menuItems,
  title: () => props.label,
  items: (b) => [
    b.copyItem(figureText(), b.labels.value.copyValue),
    ...(showDelta.value ? [b.copyItem(`${figureText()} (${deltaText.value})`, b.labels.value.copyWithDelta)] : []),
  ],
})
</script>

<template>
  <div
    :class="[rootClass, ring, pressClass]"
    :data-pressed="pressHost && pressed ? '' : undefined"
    :tabindex="tabindex"
    :data-lp-menu-host="mark"
    v-bind="rest"
    data-lp-stat
    :data-variant="tile ? 'tile' : undefined"
    data-part="root"
    @contextmenu="host.onContextMenu">
    <PressSurface
      v-if="pressHost"
      :link="link"
      :pressable="pressable"
      :label="label"
      :external="external"
      :selected="pressed"
      class="absolute inset-0 z-[2] rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      @select="emit('select')"
    />
    <div :class="ui.header" data-part="header">
      <!-- The kit's own "online" light, so a live tile reads (and is spoken)
           the same as a live server row elsewhere on the page. -->
      <LpStatus v-if="online" state="online" size="sm" hide-label />
      <LpIcon v-if="icon" :name="icon" :size="14" :class="ui.icon" data-part="icon" />
      <span :class="ui.label" data-part="label">
        <Transition v-bind="FADE">
          <LpSkeleton v-if="loading && !label" class="inline-block h-[0.8em] w-20 align-middle" />
          <span v-else>{{ label }}</span>
        </Transition>
      </span>
    </div>
    <!-- A narrow tile moves the delta under the figure rather than breaking the
         figure itself: "2085 h" split across two lines reads as two values. -->
    <div ref="row" :class="ui.row" data-part="row">
      <!-- The placeholder sits INSIDE the value's own type size, so its line box
           is the real one: the tile cannot change height when the figure lands. -->
      <span
        ref="figure"
        data-part="value"
        :class="[ui.value, figureSize.class, figureColor, fit.clipped.value ? 'inline-block overflow-hidden text-ellipsis align-bottom' : '']"
        :style="figureStyle"
        :title="figureTitle"
      >
        <!-- Each side wrapped in a plain element: LpNumberFlow renders more
             than one root node, which a Transition cannot fade. -->
        <Transition v-bind="FADE">
          <span v-if="loading" key="loading">
            <LpSkeleton class="inline-block h-[0.8em] w-[4.5ch] align-middle" />
          </span>
          <span v-else key="value">
            <LpNumberFlow
              v-if="typeof value === 'number'"
              :value="value"
              :compact="compact"
              :grouped="grouped"
              :animate-on-mount="animateOnMount"
              :decimals="decimals"
              :prefix="prefix"
              :suffix="valueSuffix"
            />
            <template v-else>{{ value }}</template>
          </span>
        </Transition>
      </span>
      <span
        v-if="loading"
        class="inline-flex items-center text-sm font-medium"
      >
        <LpSkeleton class="inline-block h-[0.9em] w-10 align-middle" />
      </span>
      <span
        v-else-if="showDelta"
        :class="[ui.delta, trendColor]"
        data-part="delta"
      >
        <LpIcon :name="trendIcon" :size="tile ? 12 : 14" />
        <!-- Rolls like the value it sits beside. Two figures on one line, one
             cutting and one counting, reads as the delta failing to update. -->
        <LpNumberFlow
          v-if="typeof delta === 'number'"
          :value="delta"
          :decimals="deltaDecimals"
          :prefix="delta > 0 ? '+' : ''"
          :suffix="deltaSuffix"
        />
        <template v-else>{{ deltaText }}</template>
      </span>
      <!-- A delta says how much it moved; the shape says how it got there. Put
           an LpSparkline (or a ring) here to answer both at once. -->
      <span v-if="$slots.trend" :class="ui.trend" data-part="trend">
        <slot name="trend" />
      </span>
    </div>
    <span v-if="hint" :class="ui.hint" data-part="hint">{{ hint }}</span>
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </div>
</template>
