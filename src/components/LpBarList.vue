<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The bar list's parts, for its `ui` prop, `lpConfig({ ui: { barList } })` and `[data-part]` CSS. */
export type BarListPart = "root" | "row" | "label" | "bar" | "image" | "icon" | "name" | "value" | "share" | "amount" | "more" | "rank" | "avatar" | "body" | "line" | "hint" | "track"

/** Wording of LpBarList. */
export type BarListLabels = { more: string; less: string }

/** One row of an LpBarList. */
export interface BarListItem<D = unknown> {
  /** A stable key (else the name). */
  id?: string
  name: string
  value: number
  /** The app's own payload, handed back with @select and the menu. */
  data?: D
  /** Iconify name or a picture shown before the name. */
  icon?: string
  image?: string
  /**
   * A person or a server: an avatar before the name. A picture's URL, or
   * `true` for initials (an identicon with `identicon`). Wins over `image`
   * and `icon`; `look="line"` draws it large enough to know a face by.
   */
  avatar?: string | true
  /** Seed of the identicon drawn while there is no picture (an id outlives a rename). */
  identicon?: string
  /** A quiet line under the name, in `look="line"`: "8 guests on average, 12 h". */
  hint?: string
  /** Makes the row a link. */
  href?: string
  /** The bar's colour (any CSS colour or a tone name); defaults to the list's. */
  color?: string
}
</script>

<script setup lang="ts">
/*
 * A ranking as bars: top players by playtime, plugins by tick time, worlds by
 * disk, mods by size. Each row's bar is its share of the largest value, with
 * the name on the bar and the figure at the end.
 *
 *   <LpBarList :items="plugins" :format="(v) => `${v} ms`" />
 *
 * - Sorted largest first (`sort="none"` keeps the given order), `limit` cuts
 *   the tail with a "+N more" button that shows the rest (and folds it back);
 *   `tone`/`color` per list or per item.
 * - `share` adds each row's part of the total ("42%"); `#meta="{ item, share }"`
 *   draws a second figure of the app's own. The value column fits its text.
 * - A list to a screen reader, each row "name, value". Rows with `href` are
 *   links; `@select` makes them buttons instead.
 * - `look="line"` for people and things worth reading about: an avatar or an
 *   icon, the name with its figure, a `hint` line, and a thin bar under them.
 *   The fill look compares lengths; this one is read row by row.
 * - `columns` lays a long ranking out in up to that many columns, as many as
 *   fit the list's own width, read down each column. `rank` numbers the rows.
 * - Bars grow in on mount (not under reduced motion). `itemMenu(item)` gives
 *   a row a right-click menu; a plain row then becomes a Tab stop, so
 *   Shift+F10 / the menu key open it from the keyboard.
 */
import { useLinkComponent } from "../composables/useLpConfig"
import { resolveLink } from "./link"
import { computed, onMounted, ref } from "vue"
import { useLocale } from "../composables/useLocale"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpAvatar from "./LpAvatar.vue"
import LpIcon from "./LpIcon.vue"
import { toneColor } from "./tone"
import { formatNumber } from "./format"

const props = withDefaults(
  defineProps<{
    items: BarListItem[]
    format?: (value: number) => string
    sort?: "desc" | "asc" | "none"
    limit?: number
    tone?: string
    /** Listening makes the rows buttons (a prop, so the list can tell someone listens). */
    onSelect?: (item: BarListItem) => void
    itemMenu?: (item: BarListItem) => ContextMenuItemDef[]
    /** Each row's share of the total, as a percentage beside the value. */
    share?: boolean
    /** `fill` (default): the bar behind the name. `line`: a thin bar under the name, its `hint` and the figures. */
    look?: "fill" | "line"
    /** Up to this many columns, as many as fit the list's own width (each at least 16rem). */
    columns?: number
    /** Numbers the rows by their place in the list. */
    rank?: boolean
    labels?: Partial<BarListLabels>
    /**
     * Classes per part: root (the list), row, label (the box with the bar and
     * the name; a link or button when the row is one), bar (the fill), image,
     * icon, name, value (the figures at the end), share (the percentage),
     * amount (the value itself), more (the "+N more" button), rank (the
     * place), avatar; and in the line look body (the text and its bar), line
     * (name and figures), hint, track (the rail under the bar).
     */
    ui?: UiOverrides<BarListPart>
  }>(),
  { sort: "desc", tone: "brand", look: "fill" },
)

const sorted = computed(() => {
  const list = [...props.items]
  if (props.sort === "desc") list.sort((a, b) => b.value - a.value)
  else if (props.sort === "asc") list.sort((a, b) => a.value - b.value)
  return list
})
/* The tail past `limit` unfolds on its button and folds back. */
const expanded = ref(false)
const shown = computed(() => (props.limit && !expanded.value ? sorted.value.slice(0, props.limit) : sorted.value))
const rest = computed(() => sorted.value.length - (props.limit ? Math.min(props.limit, sorted.value.length) : sorted.value.length))
const total = computed(() => props.items.reduce((sum, i) => sum + Math.max(0, i.value), 0) || 1)
const shareOf = (item: BarListItem) => Math.max(0, item.value) / total.value
const pct = (item: BarListItem) => formatNumber(shareOf(item) * 100, locale.value, { maximumFractionDigits: shareOf(item) < 0.1 ? 1 : 0 }) + "%"
/* Each shown row's menu, built once per render: it also decides whether a plain row is a Tab stop. */
const menus = computed(() => shown.value.map((item) => props.itemMenu?.(item) ?? []))
const max = computed(() => Math.max(0, ...props.items.map((i) => i.value)) || 1)
const locale = useLocale()
const labels = useLabels<BarListLabels>("barList", { more: "+{n} more", less: "Show less" }, () => props.labels)
const fmt = (v: number) => (props.format ? props.format(v) : formatNumber(v, locale.value))

// Through the app's router when it has one (lpConfig linkComponent), as LpLink does.
const linkComponent = useLinkComponent()
const linkOf = (href: string) => resolveLink(linkComponent.value, { href }) ?? { is: "a", props: { href } }
const colorOf = (item: BarListItem) => toneColor(item.color ?? props.tone)

const grown = ref(false)
onMounted(() => requestAnimationFrame(() => (grown.value = true)))

const barStyle = (item: BarListItem, index: number) => ({
  width: grown.value ? `${(Math.max(0, item.value) / max.value) * 100}%` : "0%",
  background: colorOf(item),
  transitionDelay: `${index * 30}ms`,
})
const lined = computed(() => props.look === "line")
const pressable = (item: BarListItem) => Boolean(item.href || props.onSelect)
const spread = computed(() => (props.columns ?? 1) > 1)
const describe = (item: BarListItem) =>
  [item.name, fmt(item.value), props.share && pct(item), lined.value && item.hint].filter(Boolean).join(", ")

const ui = useUi<BarListPart>(
  "barList",
  () => ({
    root: `m-0 list-none p-0 ${spread.value ? "gap-x-8" : lined.value ? "flex flex-col gap-1" : "flex flex-col gap-1.5"}`,
    row: `flex items-center gap-3 text-sm ${spread.value ? `break-inside-avoid ${lined.value ? "pb-1" : "pb-1.5"}` : ""}`,
    label: `relative flex min-w-0 flex-1 items-center text-start text-ink outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
      lined.value ? "gap-3 rounded-field px-2 py-2" : "h-8 gap-2 overflow-hidden rounded-inner px-2"
    }`,
    bar: `transition-[width] duration-[var(--duration-slow)] ease-[var(--ease-settle)] motion-reduce:transition-none ${
      lined.value ? "block h-full rounded-pill" : "absolute inset-y-0 start-0 rounded-inner opacity-20"
    }`,
    image: "relative size-4 shrink-0 rounded-full object-cover",
    icon: "relative shrink-0 text-muted",
    name: lined.value ? "min-w-0 flex-1 truncate font-medium" : "relative truncate",
    rank: `relative shrink-0 text-end text-xs text-muted tabular-nums ${props.items.length > 9 ? "w-4" : "w-2.5"}`,
    avatar: "relative shrink-0",
    body: "flex min-w-0 flex-1 flex-col gap-1",
    line: "flex min-w-0 items-baseline gap-3",
    hint: "truncate text-xs text-muted",
    track: "mt-0.5 block h-1 overflow-hidden rounded-pill bg-surface-soft",
    value: `flex shrink-0 items-baseline justify-end gap-2 text-end tabular-nums ${lined.value ? "" : "min-w-16"}`,
    share: "text-xs text-muted",
    amount: lined.value ? "font-medium text-ink" : "text-muted-strong",
    more: "rounded-inner px-2 py-0.5 text-xs text-muted outline-none transition-colors duration-[var(--duration-fast)] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: restAttrs } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <ul v-bind="restAttrs" :class="rootClass" :style="spread ? { columns: `16rem ${columns}` } : undefined" :data-look="look" data-lp-bar-list data-part="root">
    <!-- A plain row (no link, no @select) with an item menu is a Tab stop, as
         LpTimeline's events are, so Shift+F10 / the menu key reach its menu. -->
    <LpContextMenu v-for="(item, i) in shown" :key="item.id ?? item.name + i" :items="menus[i]!" :title="item.name">
    <li :class="ui.row" data-part="row">
      <component
        :is="item.href ? linkOf(item.href).is : onSelect ? 'button' : 'div'"
        v-bind="item.href ? linkOf(item.href).props : {}"
        :type="!item.href && onSelect ? 'button' : undefined"
        :tabindex="!item.href && !onSelect && menus[i]!.length ? 0 : undefined"
        :role="!item.href && !onSelect && menus[i]!.length ? 'group' : undefined"
        :class="[ui.label, pressable(item) ? 'hover:bg-ink/[0.04]' : '']"
        data-part="label"
        :aria-label="describe(item)"
        @click="!item.href && onSelect?.(item)"
      >
        <span v-if="!lined" :class="ui.bar" :style="barStyle(item, i)" aria-hidden="true" data-part="bar" />
        <span v-if="rank" :class="ui.rank" aria-hidden="true" data-part="rank">{{ i + 1 }}</span>
        <LpAvatar
          v-if="item.avatar"
          :src="item.avatar === true ? undefined : item.avatar"
          :alt="item.name"
          :identicon="item.identicon"
          :pixel-size="lined ? 32 : 18"
          :class="ui.avatar"
          aria-hidden="true"
          data-part="avatar"
        />
        <img v-else-if="item.image" :src="item.image" alt="" :class="ui.image" data-part="image" />
        <LpIcon v-else-if="item.icon" :name="item.icon" :size="lined ? 18 : 14" :class="ui.icon" data-part="icon" />
        <span v-if="lined" :class="ui.body" data-part="body">
          <span :class="ui.line" data-part="line">
            <span :class="ui.name" data-part="name">{{ item.name }}</span>
            <span :class="ui.value" aria-hidden="true" data-part="value">
              <slot name="meta" :item="item" :share="shareOf(item)" />
              <span v-if="share" :class="ui.share" data-part="share">{{ pct(item) }}</span>
              <span :class="ui.amount" data-part="amount">{{ fmt(item.value) }}</span>
            </span>
          </span>
          <span v-if="item.hint" :class="ui.hint" data-part="hint">{{ item.hint }}</span>
          <span :class="ui.track" aria-hidden="true" data-part="track">
            <span :class="ui.bar" :style="barStyle(item, i)" data-part="bar" />
          </span>
        </span>
        <span v-else :class="ui.name" data-part="name">{{ item.name }}</span>
      </component>
      <span v-if="!lined" :class="ui.value" aria-hidden="true" data-part="value">
        <slot name="meta" :item="item" :share="shareOf(item)" />
        <span v-if="share" :class="ui.share" data-part="share">{{ pct(item) }}</span>
        <span :class="ui.amount" data-part="amount">{{ fmt(item.value) }}</span>
      </span>
    </li>
    </LpContextMenu>
    <li v-if="rest > 0" :class="spread && '[column-span:all]'">
      <button
        type="button"
        :class="ui.more"
        :aria-expanded="expanded ? 'true' : 'false'"
        data-part="more"
        @click="expanded = !expanded"
      >{{ expanded ? labels.less : labels.more.replace("{n}", String(rest)) }}</button>
    </li>
  </ul>
</template>
