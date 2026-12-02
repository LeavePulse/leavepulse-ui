<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The share bar's parts, for its `ui` prop, `lpConfig({ ui: { shareBar } })` and `[data-part]` CSS. */
export type ShareBarPart = "root" | "label" | "bar" | "segment" | "legend" | "chip" | "swatch"

/** One part of an LpShareBar. */
export interface SharePart<D = unknown> {
  label: string
  value: number
  /** A tone name or any CSS colour; unset parts take the chart palette in order. */
  tone?: string
  /** The app's own payload. */
  data?: D
}
</script>

<script setup lang="ts">
/*
 * Where the whole went: one bar of parts adding up to 100% (time by activity,
 * players by version, disk by world), with a legend that names each part, its
 * amount and its share. LpQuota stacks against a limit; this one has none.
 *
 *   <LpShareBar :parts="[{ label: 'Building', value: 120 }, …]" :format="(m) => `${m} min`" label="Time" />
 *
 * - The bar and legend are LpQuota's (StackedBar): parts grow in once seen,
 *   hovering one lights it on the bar and in the legend.
 * - To a screen reader: the legend, a list of "label, amount, share".
 * - `sort` orders the parts largest first; `hideLegend` for a bare bar.
 */
import { computed } from "vue"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useLocale } from "../composables/useLocale"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useRevealedValue } from "../composables/useRevealedValue"
import { formatNumber } from "./format"
import { quotaSegments } from "./quota"
import StackedBar from "./StackedBar.vue"
import { toneColor } from "./tone"

const props = withDefaults(
  defineProps<{
    parts: SharePart[]
    /** A name for the whole, read first. */
    label?: string
    format?: (value: number) => string
    sort?: boolean
    hideLegend?: boolean
    animateOnMount?: boolean
    /**
     * Classes per part: root, label (the name above), bar (the track),
     * segment (each part on the bar), legend (the list), chip (a legend
     * entry), swatch (its colour dot).
     */
    ui?: UiOverrides<ShareBarPart>
    /** Right-click menu: Copy (every part, a line each), then `menuItems`. Default on; false leaves the browser's own. */
    menu?: boolean
    /** The app's actions, below Copy. Given, the bar is also a Tab stop, so Shift+F10 reaches them. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { sort: false, hideLegend: false, animateOnMount: true, menu: true },
)
const locale = useLocale()
const fmt = (v: number) => (props.format ? props.format(v) : formatNumber(v, locale.value))
const pct = (share: number) => formatNumber(share * 100, locale.value, { maximumFractionDigits: share < 0.1 && share > 0 ? 1 : 0 }) + "%"

const segments = computed(() => {
  const list = props.sort ? [...props.parts].sort((a, b) => b.value - a.value) : props.parts
  return quotaSegments(
    list.map((p) => ({ label: p.label, value: p.value, color: p.tone ? toneColor(p.tone) : undefined })),
    null,
  ).segments
})
const { el: anchor, revealed } = useRevealedValue(() => props.parts.length, { animateOnMount: () => props.animateOnMount })

const ui = useUi<ShareBarPart>(
  "shareBar",
  () => ({ root: "flex w-full flex-col", label: "mb-1.5 text-sm text-ink", bar: "", segment: "", legend: "", chip: "", swatch: "" }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

// Every part as the legend reads it, a line each: "Building: 120 min (40%)".
const { host, tabindex, mark, ring } = useReadingMenu({
  yields: false,
  menu: () => props.menu,
  menuItems: () => props.menuItems,
  title: () => props.label,
  items: (b) => [b.copyItem(segments.value.map((seg) => `${seg.label}: ${fmt(seg.value)} (${pct(seg.share)})`).join("\n"))],
})
</script>

<template>
  <div
    :ref="(el) => (anchor = el as Element | null)"
    v-bind="rest"
    :class="[rootClass, ring]"
    :tabindex="tabindex"
    :data-lp-menu-host="mark"
    data-lp-share-bar
    data-part="root"
    @contextmenu="host.onContextMenu"
  >
    <span v-if="label" :class="ui.label" data-part="label">{{ label }}</span>
    <StackedBar :segments="segments" :revealed="revealed" :format="fmt" :percent="pct" :legend="!hideLegend" tall :ui="ui" />
    <!-- The legend is read as it is; without it, the same list for a screen reader. -->
    <ul v-if="hideLegend" class="sr-only" :aria-label="label">
      <li v-for="seg in segments" :key="seg.label">{{ seg.label }}, {{ fmt(seg.value) }}, {{ pct(seg.share) }}</li>
    </ul>
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </div>
</template>
