<script lang="ts">
export default { inheritAttrs: false }

/** The data list's parts, for its `ui` prop, `lpConfig({ ui: { dataList } })` and `[data-part]` CSS. */
export type DataListPart = "root" | "list" | "row" | "icon" | "label" | "hint" | "value" | "text" | "sub" | "empty" | "copy" | "unloaded"

export interface DataListItem {
  /** Stable key, used for slots (`#value-<key>`, `#label-<key>`) and list identity. Defaults to the label. */
  key?: string
  label: string
  /** The value. Empty (`null`, `undefined`, `""`) shows the placeholder. */
  value?: string | number | null
  /** A second, quieter line under the value: since when, out of how much, whose. */
  sub?: string
  /** An icon before the label (Iconify name). */
  icon?: string
  /** Offer a copy button for this value. */
  copyable?: boolean
  /** Monospace, for ids, addresses, hashes, versions. */
  mono?: boolean
  /** The label in monospace: a config key, an env var, a field name. Over the list's `monoLabels`. */
  monoLabel?: boolean
  /** A note on what the label means, behind an info icon. */
  hint?: string
}

export interface DataListLabels extends Record<string, string> {
  empty: string
}
</script>

<script setup lang="ts">
/*
 * Facts about one thing, as label and value pairs: a server's address,
 * region, uptime and version; an account's id, plan and creation date.
 *
 *   <LpDataList :items="[
 *     { label: 'Address', value: '10.0.4.12:25565', mono: true, copyable: true },
 *     { label: 'Region', value: 'Frankfurt' },
 *     { label: 'Players', value: online },
 *   ]" />
 *
 * Rendered as a real description list (<dl>/<dt>/<dd>), so assistive tech
 * reads each value with its label.
 *
 * Side by side when there is room, label above value when there is not —
 * decided by the list's OWN width (a container query), not the window's: the
 * same list sits in a wide page and in a narrow side panel, and only its own
 * width says which reads better. Labels share one column, so values line up.
 *
 * Values are watched things — a player count, a status — so a short value
 * that changes rolls to the new one (LpRollingText) instead of flicking.
 */
import { computed, ref, shallowRef, TransitionGroup, useSlots, watch } from "vue"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useResizeObserver } from "../composables/useResizeObserver"
import { isHTMLElement } from "../composables/useView"
import { useVirtualRows } from "../composables/useVirtualRows"
import LpCopyButton from "./LpCopyButton.vue"
import LpIcon from "./LpIcon.vue"
import LpRollingText from "./LpRollingText.vue"
import LpSkeleton from "./LpSkeleton.vue"
import LpTooltip from "./LpTooltip.vue"

const props = withDefaults(
  defineProps<{
    items: DataListItem[]
    /**
     * `auto` (default) is side by side, stacking when the list itself is
     * narrower than ~20rem. `horizontal` and `stacked` fix one.
     */
    layout?: "auto" | "horizontal" | "stacked"
    /** Hairlines between rows, for a long list read as a table. */
    divided?: boolean
    size?: "sm" | "md"
    /** Every label in monospace, for keys rather than words (`max_players`, `JAVA_OPTS`); an item's `monoLabel` wins. */
    monoLabels?: boolean
    labels?: Partial<DataListLabels>
    /**
     * Classes per part: root (the sized box), list (the <dl> grid), row, label
     * (the <dt>), icon (the one before the label), hint (its info button), value (the <dd>), text (the value's
     * own text), sub (the line under it), empty (the placeholder), copy (the copy button), unloaded (a row
     * not loaded yet, with `virtualTotal`).
     */
    ui?: UiOverrides<DataListPart>
    /**
     * Right-click menu: over a row, Copy value and Copy with label ("Region:
     * Frankfurt"); always Copy all (every row, a line each); then `menuItems`.
     * Default on; false leaves the browser's own.
     */
    menu?: boolean
    /** The app's actions, below the copies. Given, the list is also a Tab stop, so Shift+F10 reaches them. */
    menuItems?: ContextMenuItemDef[]
    /**
     * Draw only the rows in view, for a list of hundreds or thousands, each
     * exactly this tall in px. The list scrolls in its nearest scrolling
     * ancestor (an LpScrollArea, any `overflow: auto` box) or the page. Rows
     * fade in and slide only when the list is drawn whole, and the label
     * column is as wide as the labels drawn.
     */
    virtualRowHeight?: number
    /** As `virtualRowHeight`, for rows of different heights (labels or values that wrap): about this tall in px, each drawn row measured. */
    virtualEstimate?: number
    /** Rows drawn beyond each edge of the view. */
    virtualOverscan?: number
    /**
     * Windowed, how many rows the list has in all when `items` holds only the
     * first of them: the rest are drawn as placeholders (the `unloaded` slot,
     * pulsing lines by default) and `loadRows` asks for those in view.
     */
    virtualTotal?: number
  }>(),
  { layout: "auto", size: "md", monoLabels: false, menu: true },
)

const emit = defineEmits<{
  /** Windowed with `virtualTotal`: unloaded rows came into view, `start` to `end` exclusive. Load them into `items`. */
  (e: "loadRows", range: { start: number; end: number }): void
}>()

const text = useLabels<DataListLabels>("dataList", { empty: "—" }, () => props.labels)
const slots = useSlots()

const keyOf = (item: DataListItem) => item.key ?? item.label

// Row identity: the key, numbered from its second use, so two rows with one
// label stay two rows. A slot name still addresses them by `keyOf`.
const rowKeys = computed(() => {
  const uses = new Map<string, number>()
  return props.items.map((item) => {
    const key = keyOf(item)
    const use = uses.get(key) ?? 0
    uses.set(key, use + 1)
    return use ? `${key}#${use}` : key
  })
})
const listEl = shallowRef<HTMLElement | null>(null)
const setList = (el: unknown) => (listEl.value = isHTMLElement(el) ? el : ((el as { $el?: HTMLElement } | null)?.$el ?? null))
/* Rows fade in and slide while the list is drawn whole. Windowed, rows come and go as it scrolls: a plain <dl>, nothing measured for a move. */
const MOTION = {
  tag: "dl",
  moveClass: "transition-transform duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none",
  enterActiveClass: "transition-opacity duration-(--duration-medium) motion-reduce:transition-none",
  enterFromClass: "opacity-0",
  leaveActiveClass: "hidden",
}
const virtual = useVirtualRows({
  count: () => props.items.length,
  key: (index) => rowKeys.value[index] ?? String(index),
  rowHeight: () => props.virtualRowHeight,
  estimate: () => props.virtualEstimate,
  overscan: () => props.virtualOverscan,
  total: () => props.virtualTotal,
  list: listEl,
})
watch(
  () => virtual.unloaded.value,
  (range, before) => {
    if (range && (range.start !== before?.start || range.end !== before?.end)) emit("loadRows", range)
  },
  { immediate: true },
)
/*
 * The label column fits the labels drawn, and windowed those change as the
 * list scrolls: the column would breathe and values beside it rewrap under
 * the reader. It only widens instead, to the widest label met, until the
 * list itself changes width.
 */
const labelWidth = ref(0)
let listWidth = 0
watch(
  () => virtual.range.value,
  () => {
    const label = virtual.on.value ? listEl.value?.querySelector("[data-part=label]") : null
    const width = label?.getBoundingClientRect().width ?? 0
    if (width > labelWidth.value + 0.5) labelWidth.value = width
  },
  { flush: "post" },
)
useResizeObserver(listEl, (_, el) => {
  const width = el.getBoundingClientRect().width
  if (Math.abs(width - listWidth) < 0.5) return
  listWidth = width
  labelWidth.value = 0
})
const shown = computed(() => virtual.rows.value.map((i) => ({ item: props.items[i], i })))
const isEmpty = (value: DataListItem["value"]) => value === null || value === undefined || value === ""
// Long text wraps; rolling a paragraph would clip it to one line.
const rolls = (value: DataListItem["value"]) => !isEmpty(value) && String(value).length <= 48

/*
 * Literal classes per layout: the consuming app's Tailwind scans this file as
 * text, so container variants built at runtime would never be emitted.
 *   - the list is a two-column grid, each row a subgrid, so every label
 *     shares the first column and every value starts on one line;
 *   - stacked collapses it to one column.
 */
const GRID = {
  auto: "grid-cols-1 @xs:grid-cols-[fit-content(40%)_minmax(0,1fr)]",
  horizontal: "grid-cols-[fit-content(40%)_minmax(0,1fr)]",
  stacked: "grid-cols-1",
} as const
const ROW = {
  auto: "gap-0.5 @xs:col-span-2 @xs:grid-cols-subgrid @xs:gap-x-6",
  horizontal: "col-span-2 grid-cols-subgrid gap-x-6",
  stacked: "gap-0.5",
} as const

const ui = useUi<DataListPart>(
  "dataList",
  () => ({
    root: "@container w-full",
    list: "grid",
    row: "group/row grid items-baseline",
    label: "flex min-w-0 items-center gap-1 text-muted [overflow-wrap:anywhere]",
    // Holds an empty character beside the glyph: the row's baseline is the first item's, and it has to be the text's.
    icon: "me-1 inline-flex shrink-0 items-center self-start",
    hint: "lp-tap grid size-4 shrink-0 place-items-center rounded-full text-muted/80 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
    value: "flex min-w-0 items-center gap-1.5 text-ink",
    text: "min-w-0 flex-1 [overflow-wrap:anywhere]",
    sub: "mt-0.5 block font-sans text-xs text-muted",
    empty: "text-muted",
    unloaded: "pointer-events-none select-none",
    copy: "-my-1 size-6 shrink-0 opacity-0 transition-opacity duration-(--duration-fast) group-hover/row:opacity-100 focus-visible:opacity-100 data-[state=copied]:opacity-100 [@media(hover:none)]:opacity-100",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
const pad = computed(() => (props.size === "sm" ? "py-1.5 text-xs" : "py-2.5 text-sm"))

// A value as the row shows it: its own text, else what a slot drew there.
const valueOf = (item: DataListItem, row?: Element | null) =>
  isEmpty(item.value) ? (row?.querySelector("[data-part=text]")?.textContent?.trim() ?? "") : String(item.value)
const { host, tabindex, mark, ring } = useReadingMenu<{ item?: DataListItem; text: string }>({
  yields: false,
  menu: () => props.menu,
  menuItems: () => props.menuItems,
  context: (event) => {
    const row = (event.target as Element | null)?.closest?.("[data-lp-data-row]")
    const item = row ? props.items[Number(row.getAttribute("data-lp-data-row"))] : undefined
    return { item, text: item ? valueOf(item, row) : "" }
  },
  items: (b, { item, text }) => {
    const t = b.labels.value
    return [
      ...(item ? [b.copyItem(text, t.copyValue), b.copyItem(`${item.label}: ${text}`, t.copyWithLabel)] : []),
      b.copyItem(props.items.map((it) => `${it.label}: ${isEmpty(it.value) ? "" : it.value}`).join("\n"), t.copyAll),
    ]
  },
})
</script>

<template>
  <div
    :class="[rootClass, ring]"
    :tabindex="tabindex"
    :data-lp-menu-host="mark"
    v-bind="rest"
    data-lp-data-list
    data-part="root"
    @contextmenu="host.onContextMenu"
  >
    <component
      :is="virtual.on.value ? 'dl' : TransitionGroup"
      :ref="setList"
      v-bind="virtual.on.value ? undefined : MOTION"
      :class="[ui.list, GRID[layout]]"
      data-part="list"
    >
      <div v-if="virtual.range.value.before" key="lp-virtual-before" class="col-span-full" aria-hidden="true" :style="{ height: `${virtual.range.value.before}px` }" />
      <template v-for="{ item, i } in shown" :key="item ? rowKeys[i] : `lp-unloaded-${i}`">
      <div
        v-if="!item"
        :class="[ui.row, ROW[layout], pad, ui.unloaded, divided && i > 0 ? 'border-t border-line' : '']"
        aria-hidden="true"
        data-part="unloaded"
        v-bind="virtual.rowAttrs(i)"
      >
        <slot name="unloaded" :index="i">
          <LpSkeleton class="h-3.5 w-24 max-w-full" />
          <LpSkeleton class="h-3.5 w-40 max-w-full" />
        </slot>
      </div>
      <div
        v-else
        :class="[ui.row, ROW[layout], pad, divided && i > 0 ? 'border-t border-line' : '']"
        :data-lp-data-row="i"
        data-part="row"
        v-bind="virtual.on.value ? virtual.rowAttrs(i) : undefined"
      >
        <dt
          :class="[ui.label, (item.monoLabel ?? monoLabels) ? 'font-mono' : '']"
          :style="labelWidth ? { minWidth: `${labelWidth}px` } : undefined"
          data-part="label"
        >
          <span v-if="item.icon" :class="ui.icon" aria-hidden="true" data-part="icon">&#8203;<LpIcon :name="item.icon" :size="size === 'sm' ? 13 : 15" /></span>
          <slot :name="`label-${keyOf(item)}`" :item="item">
            <slot name="label" :item="item">{{ item.label }}</slot>
          </slot>
          <LpTooltip v-if="item.hint" :content="item.hint">
            <button
              type="button"
              :class="ui.hint"
              data-part="hint"
              :aria-label="item.hint"
            >
              <LpIcon name="lucide:info" :size="12" />
            </button>
          </LpTooltip>
        </dt>
        <dd :class="[ui.value, item.mono ? 'font-mono' : '']" data-part="value">
          <span :class="ui.text" data-part="text">
            <slot
              v-if="slots[`value-${keyOf(item)}`] || slots.value"
              :name="slots[`value-${keyOf(item)}`] ? `value-${keyOf(item)}` : 'value'"
              :item="item"
              :value="item.value"
            />
            <span v-else-if="isEmpty(item.value)" :class="ui.empty" data-part="empty">{{ text.empty }}</span>
            <LpRollingText v-else-if="rolls(item.value)" :value="item.value!" align="start" wrap />
            <template v-else>{{ item.value }}</template>
            <span v-if="item.sub" :class="ui.sub" data-part="sub">{{ item.sub }}</span>
          </span>
          <!-- Quiet until the row is hovered or focused; always there on touch,
               where nothing hovers. -->
          <LpCopyButton
            v-if="item.copyable && !isEmpty(item.value)"
            :value="String(item.value)"
            size="xs"
            :class="ui.copy"
            data-part="copy"
          />
        </dd>
      </div>
      </template>
      <div v-if="virtual.range.value.after" key="lp-virtual-after" class="col-span-full" aria-hidden="true" :style="{ height: `${virtual.range.value.after}px` }" />
    </component>
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </div>
</template>
