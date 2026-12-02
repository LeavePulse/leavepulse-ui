<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The category bar's parts, for its `ui` prop, `lpConfig({ ui: { categoryBar } })` and `[data-part]` CSS. */
export type CategoryBarPart = "root" | "bar" | "track" | "band" | "marker" | "labels" | "tick"

/** One band of an LpCategoryBar: from the previous band's end up to `to`. */
export interface CategoryBand {
  to: number
  /** A tone name (danger, warning, success, brand, neutral) or any CSS colour. */
  tone: string
  label?: string
}
</script>

<script setup lang="ts">
/*
 * A straight bar cut into bands, with a marker at the current value: TPS
 * against red / amber / green, RAM headroom, ping bands. Reads in a table cell
 * or a KPI card where a dial would be too big.
 *
 *   <LpCategoryBar :value="17.4" :min="0" :bands="[{ to: 12, tone: 'danger' }, { to: 18, tone: 'warning' }, { to: 20, tone: 'success' }]" />
 *
 * - `bands` run from `min` up, each to its `to`; the last one's end is the max.
 * - A meter to a screen reader (`label`, value, and the band it is in).
 * - `showLabels` prints the band edges under the bar.
 */
import { computed } from "vue"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpCollapse from "./LpCollapse.vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { toneColor } from "./tone"
import { formatNumber } from "./format"
import { useLocale } from "../composables/useLocale"

const props = withDefaults(
  defineProps<{
    value?: number
    bands: CategoryBand[]
    min?: number
    label?: string
    showLabels?: boolean
    format?: (value: number) => string
    /**
     * Classes per part: root, bar (the box holding track and marker), track
     * (the row of bands), band (each one), marker (the dot at the value),
     * labels (the row of edges under it), tick (each edge's number).
     */
    ui?: UiOverrides<CategoryBarPart>
    /** Right-click menu: Copy value (with the band's name), then `menuItems`. Default on; false leaves the browser's own. */
    menu?: boolean
    /** The app's actions, below Copy. Given, the bar is also a Tab stop, so Shift+F10 reaches them. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { min: 0, showLabels: false, menu: true },
)

const max = computed(() => props.bands[props.bands.length - 1]?.to ?? props.min + 1)
const span = computed(() => max.value - props.min || 1)
const colorOf = (tone: string) => toneColor(tone)
const segments = computed(() => {
  let from = props.min
  return props.bands.map((b) => {
    const seg = { ...b, from, width: ((b.to - from) / span.value) * 100, color: colorOf(b.tone) }
    from = b.to
    return seg
  })
})
const clamped = computed(() => (props.value == null ? null : Math.min(max.value, Math.max(props.min, props.value))))
const at = computed(() => (clamped.value == null ? null : ((clamped.value - props.min) / span.value) * 100))
const band = computed(() => (props.value == null ? undefined : segments.value.find((s) => props.value! <= s.to) ?? segments.value[segments.value.length - 1]))
const locale = useLocale()
const fmt = (v: number) => (props.format ? props.format(v) : formatNumber(v, locale.value))

const ui = useUi<CategoryBarPart>(
  "categoryBar",
  () => ({
    root: "flex w-full flex-col gap-1",
    bar: "relative h-2",
    track: "flex h-full gap-0.5 overflow-hidden rounded-pill",
    band: "h-full",
    marker:
      "absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface shadow transition-[inset-inline-start] duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none rtl:translate-x-1/2",
    labels: "relative h-4 text-[10px] tabular-nums text-muted",
    tick: "absolute",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

const reading = computed(() => (props.value == null ? "" : `${fmt(props.value)}${band.value?.label ? ` (${band.value.label})` : ""}`))
const { host, tabindex, mark, ring } = useReadingMenu({
  menu: () => props.menu,
  menuItems: () => props.menuItems,
  title: () => props.label,
  items: (b) => [b.copyItem(reading.value, b.labels.value.copyValue)],
})
</script>

<template>
  <div
    v-bind="rest"
    :class="[rootClass, ring]"
    :tabindex="tabindex"
    :data-lp-menu-host="mark"
    role="meter"
    :aria-label="label"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :aria-valuenow="value"
    :aria-valuetext="value == null ? undefined : `${fmt(value)}${band?.label ? `, ${band.label}` : ''}`"
    data-lp-category-bar
    data-part="root"
    @contextmenu="host.onContextMenu"
  >
    <div :class="ui.bar" data-part="bar">
      <div :class="ui.track" data-part="track">
        <span v-for="(s, i) in segments" :key="i" :class="ui.band" data-part="band" :style="{ width: `${s.width}%`, background: s.color, opacity: band === s || value == null ? 1 : 0.35 }" />
      </div>
      <span
        v-if="at != null"
        :class="ui.marker"
        :style="{ insetInlineStart: `${at}%`, background: band?.color }"
        aria-hidden="true"
        data-part="marker"
      />
    </div>
    <!-- The gap above the labels folds with them (pulled back by the negative margin). -->
    <LpCollapse :open="showLabels" class="-mt-1">
    <div class="pt-1">
    <div :class="ui.labels" aria-hidden="true" data-part="labels">
      <span :class="[ui.tick, 'start-0']" data-part="tick">{{ fmt(min) }}</span>
      <span v-for="(s, i) in segments" :key="i" :class="[ui.tick, '-translate-x-1/2', i === segments.length - 1 ? '!translate-x-[-100%] rtl:!translate-x-0' : 'rtl:translate-x-1/2']" data-part="tick" :style="{ insetInlineStart: `${((s.to - min) / (max - min || 1)) * 100}%` }">{{ fmt(s.to) }}</span>
    </div>
    </div>
    </LpCollapse>
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </div>
</template>
