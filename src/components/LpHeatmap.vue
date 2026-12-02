<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The heatmap's parts, for its `ui` prop, `lpConfig({ ui: { heatmap } })` and `[data-part]` CSS. */
export type HeatmapPart = "root" | "grid" | "columnLabel" | "rowLabel" | "cell" | "legend" | "readout" | "swatch"

/** Wording of LpHeatmap. */
export type HeatmapLabels = { less: string; more: string }
</script>

<script setup lang="ts">
/*
 * Values on a grid, as shades: players online by hour × weekday, incidents a
 * day, requests per node per hour. Where the busy hours are reads at a glance.
 *
 *   <LpHeatmap :rows="['Mon', …]" :columns="hours" :values="matrix" :format="(v) => `${v} players`" />
 *
 * - `values[row][column]`; `null` is no data (an empty cell). Shades run from
 *   the surface to `tone` between `min` and `max` (the data's own range unless
 *   given), in `steps` levels with a legend under the grid.
 * - A table to a screen reader, each cell named "row, column: value"; the
 *   tooltip on hover says the same.
 * - The cells fade in column by column when it comes into view, and change
 *   shade smoothly when the values do.
 */
import { computed, ref } from "vue"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus } from "./menuText"
import { toCsv } from "./exportData"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useReveal } from "../composables/useReveal"
import { matchesCombo } from "../composables/useHotkeys"
import { toneLook } from "./tone"
import { formatNumber } from "./format"
import { useLocale } from "../composables/useLocale"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    rows: string[]
    columns: string[]
    values: (number | null)[][]
    min?: number
    max?: number
    tone?: string
    steps?: number
    format?: (value: number) => string
    /** Show every n-th column label (for 24 hours, 3 or 6). */
    columnLabelEvery?: number
    caption?: string
    labels?: Partial<HeatmapLabels>
    /**
     * Classes per part: root, grid (the table), columnLabel and rowLabel (the
     * headers), cell, legend (the row under the grid), readout (the cell read
     * out in it), swatch (each step of the less-to-more scale).
     */
    ui?: UiOverrides<HeatmapPart>
    /**
     * Right-click menu (or Shift+F10 on the focused cell): over a cell, Copy
     * value and Copy with label ("Mon, 14:00: 31"); always Copy as CSV (the
     * whole grid, a row per row), then `menuItems`. Default on; false leaves
     * the browser's own.
     */
    menu?: boolean
    /** The app's actions, below the copies. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { tone: "brand", steps: 5, columnLabelEvery: 1, menu: true },
)
const labels = useLabels<HeatmapLabels>("heatmap", { less: "Less", more: "More" }, () => props.labels)

const flat = computed(() => props.values.flat().filter((v): v is number => v != null))
// The data's own range (900–1000 has contrast too); 0 only when there is no data.
const lo = computed(() => props.min ?? (flat.value.length ? Math.min(...flat.value) : 0))
const hi = computed(() => props.max ?? Math.max(...flat.value, lo.value + 1))
const level = (v: number | null) => (v == null ? -1 : Math.min(props.steps - 1, Math.floor(((v - lo.value) / (hi.value - lo.value || 1)) * props.steps)))
const color = computed(() => toneLook(props.tone).color)
const shade = (l: number) => (l < 0 ? "transparent" : `color-mix(in oklab, ${color.value} ${Math.round(12 + (l / Math.max(1, props.steps - 1)) * 88)}%, var(--color-surface-soft))`)
const locale = useLocale()
const fmt = (v: number | null) => (v == null ? "—" : props.format ? props.format(v) : formatNumber(v, locale.value))

/* The roving cell, and what is read out under the grid. */
type Cell = { i: number; j: number }
const at = ref<Cell>({ i: 0, j: 0 })
const shown = ref<Cell | null>(null)
const pointed = ref<Cell | null>(null)
const readout = computed(() => {
  const c = pointed.value ?? shown.value
  if (!c) return ""
  return `${props.rows[c.i]}, ${props.columns[c.j]}: ${fmt(props.values[c.i]?.[c.j] ?? null)}`
})
function onKeydown(event: KeyboardEvent) {
  const rows = props.rows.length
  const cols = props.columns.length
  if (!rows || !cols) return
  let { i, j } = at.value
  const rtl = (event.currentTarget as HTMLElement).matches(":dir(rtl)")
  switch (event.key) {
    case "ArrowRight": j += rtl ? -1 : 1; break
    case "ArrowLeft": j += rtl ? 1 : -1; break
    case "ArrowDown": i += 1; break
    case "ArrowUp": i -= 1; break
    case "Home": j = 0; if (matchesCombo(event, "Ctrl+Home")) i = 0; break
    case "End": j = cols - 1; if (matchesCombo(event, "Ctrl+End")) i = rows - 1; break
    case "PageDown": i = rows - 1; break
    case "PageUp": i = 0; break
    default: return
  }
  event.preventDefault()
  at.value = { i: Math.max(0, Math.min(rows - 1, i)), j: Math.max(0, Math.min(cols - 1, j)) }
  const table = event.currentTarget as HTMLElement
  table.querySelector<HTMLElement>(`[data-cell="${at.value.i}:${at.value.j}"]`)?.focus()
}

const { el, revealed } = useReveal({ threshold: 0.2 })
const ui = useUi<HeatmapPart>(
  "heatmap",
  () => ({
    root: "inline-flex max-w-full flex-col gap-2 overflow-x-auto",
    grid: "border-separate border-spacing-[3px] text-[10px] text-muted",
    columnLabel: "font-normal",
    rowLabel: "pe-1 text-end font-normal",
    cell: "size-4 min-w-4 rounded-[3px] p-0 outline-none transition-[background-color,opacity,scale] duration-[var(--duration-slow)] ease-[var(--ease-emphasized)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-surface motion-reduce:transition-none",
    legend: "flex items-center justify-end gap-1 text-[10px] text-muted",
    readout: "me-auto min-h-[1lh] tabular-nums text-ink",
    swatch: "size-3 rounded-[3px]",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

/* The grid as CSV: a label column, then one per column, empty where there is no data. */
function gridCsv(): string {
  return toCsv(
    props.rows.map((label, i) => ({ label, i })),
    [{ key: "label", label: "" }, ...props.columns.map((c, j) => ({ key: String(j), label: c, value: (r: { i: number }) => props.values[r.i]?.[j] ?? null }))],
  )
}
const host = useMenuHost<{ cell: Cell | null }>(
  (event) => {
    const [i, j] = ((event.target as Element | null)?.closest?.("[data-cell]")?.getAttribute("data-cell") ?? "").split(":").map(Number)
    return { cell: i === undefined || j === undefined || Number.isNaN(i) || Number.isNaN(j) ? null : { i, j } }
  },
  (b, { cell }) => {
    const t = b.labels.value
    const value = cell ? (props.values[cell.i]?.[cell.j] ?? null) : null
    const own: ContextMenuItemDef[] = cell
      ? [
          b.copyItem(value == null ? "" : String(value), t.copyValue),
          b.copyItem(`${props.rows[cell.i]}, ${props.columns[cell.j]}: ${fmt(value)}`, t.copyWithLabel),
        ]
      : []
    return {
      title: cell ? `${props.rows[cell.i]}, ${props.columns[cell.j]}` : props.caption,
      items: joinMenus(own, [{ ...b.copyItem(gridCsv, t.copyCsv), icon: "lucide:table" }], props.menuItems),
    }
  },
  { enabled: () => props.menu },
)
</script>

<template>
  <div
    ref="el"
    v-bind="rest"
    :class="rootClass"
    :data-lp-menu-host="menu ? '' : undefined"
    data-lp-heatmap
    data-part="root"
    @contextmenu="host.onContextMenu"
  >
    <!-- A grid: one Tab stop, arrows walk the cells, and the cell under focus or the pointer is read out below. -->
    <table
      role="grid"
      :aria-label="caption"
      :class="ui.grid"
      data-part="grid"
      @keydown="onKeydown"
      @pointerleave="pointed = null"
    >
      <caption v-if="caption" class="sr-only">{{ caption }}</caption>
      <thead>
        <tr>
          <td />
          <th v-for="(c, j) in columns" :key="j" scope="col" :class="ui.columnLabel" data-part="columnLabel">
            <span :class="j % columnLabelEvery === 0 ? '' : 'sr-only'">{{ c }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(r, i) in rows" :key="i">
          <th scope="row" :class="ui.rowLabel" data-part="rowLabel">{{ r }}</th>
          <td
            v-for="(c, j) in columns"
            :key="j"
            role="gridcell"
            :tabindex="i === at.i && j === at.j ? 0 : -1"
            :data-cell="`${i}:${j}`"
            :class="[ui.cell, values[i]?.[j] == null ? 'outline outline-1 -outline-offset-1 outline-line' : '']"
            data-part="cell"
            :style="{ background: shade(level(values[i]?.[j] ?? null)), opacity: revealed ? 1 : 0, scale: revealed ? '1' : '0.6', transitionDelay: revealed ? `${j * 18}ms` : '0ms' }"
            :aria-label="`${r}, ${c}: ${fmt(values[i]?.[j] ?? null)}`"
            :data-level="level(values[i]?.[j] ?? null)"
            @focus="at = { i, j }; shown = { i, j }"
            @blur="shown = null"
            @pointerenter="pointed = { i, j }"
          >
            <span class="sr-only">{{ fmt(values[i]?.[j] ?? null) }}</span>
          </td>
        </tr>
      </tbody>
    </table>
    <div :class="ui.legend" aria-hidden="true" data-part="legend">
      <!-- What the cell under focus or the pointer holds: a sighted keyboard user had only a hover title. -->
      <span :class="ui.readout" data-part="readout">{{ readout }}</span>
      {{ labels.less }}
      <span v-for="l in steps" :key="l" :class="ui.swatch" data-part="swatch" :style="{ background: shade(l - 1) }" />
      {{ labels.more }}
    </div>
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </div>
</template>
