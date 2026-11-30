<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpBarList. */
export type BarListLabels = { more: string }

/** One row of an LpBarList. */
export interface BarListItem {
  name: string
  value: number
  /** Iconify name or a picture shown before the name. */
  icon?: string
  image?: string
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
 *   the tail with a "+N more" line; `tone`/`color` per list or per item.
 * - A list to a screen reader, each row "name, value". Rows with `href` are
 *   links; `@select` makes them buttons instead.
 * - Bars grow in on mount (not under reduced motion). `itemMenu(item)` gives
 *   a row a right-click menu.
 */
import { useLinkComponent } from "../composables/useLpConfig"
import { resolveLink } from "./link"
import { computed, onMounted, ref } from "vue"
import { useLocale } from "../composables/useLocale"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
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
    labels?: Partial<BarListLabels>
  }>(),
  { sort: "desc", tone: "brand" },
)

const sorted = computed(() => {
  const list = [...props.items]
  if (props.sort === "desc") list.sort((a, b) => b.value - a.value)
  else if (props.sort === "asc") list.sort((a, b) => a.value - b.value)
  return list
})
const shown = computed(() => (props.limit ? sorted.value.slice(0, props.limit) : sorted.value))
const rest = computed(() => sorted.value.length - shown.value.length)
const max = computed(() => Math.max(0, ...props.items.map((i) => i.value)) || 1)
const locale = useLocale()
const labels = useLabels<BarListLabels>("barList", { more: "+{n} more" }, () => props.labels)
const fmt = (v: number) => (props.format ? props.format(v) : formatNumber(v, locale.value))

// Through the app's router when it has one (lpConfig linkComponent), as LpLink does.
const linkComponent = useLinkComponent()
const linkOf = (href: string) => resolveLink(linkComponent.value, { href }) ?? { is: "a", props: { href } }
const colorOf = (item: BarListItem) => toneColor(item.color ?? props.tone)

const grown = ref(false)
onMounted(() => requestAnimationFrame(() => (grown.value = true)))

const { class: rootClass, attrs: restAttrs } = useMergedAttrs(() => "m-0 flex list-none flex-col gap-1.5 p-0")
</script>

<template>
  <ul v-bind="restAttrs" :class="rootClass" data-lp-bar-list>
    <LpContextMenu v-for="(item, i) in shown" :key="item.name + i" :items="itemMenu ? itemMenu(item) : []" :title="item.name">
    <li class="flex items-center gap-3 text-sm" data-part="row">
      <component
        :is="item.href ? linkOf(item.href).is : onSelect ? 'button' : 'div'"
        v-bind="item.href ? linkOf(item.href).props : {}"
        :type="!item.href && onSelect ? 'button' : undefined"
        class="relative flex h-8 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-inner px-2 text-start text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring"
        :class="item.href || onSelect ? 'hover:bg-ink/[0.04]' : ''"
        :aria-label="`${item.name}, ${fmt(item.value)}`"
        @click="!item.href && onSelect?.(item)"
      >
        <span
          class="absolute inset-y-0 start-0 rounded-inner opacity-20 transition-[width] duration-[var(--duration-slow)] ease-[var(--ease-settle)] motion-reduce:transition-none"
          :style="{ width: grown ? `${(Math.max(0, item.value) / max) * 100}%` : '0%', background: colorOf(item), transitionDelay: `${i * 30}ms` }"
          aria-hidden="true"
          data-part="bar"
        />
        <img v-if="item.image" :src="item.image" alt="" class="relative size-4 shrink-0 rounded-full object-cover" />
        <LpIcon v-else-if="item.icon" :name="item.icon" :size="14" class="relative shrink-0 text-muted" />
        <span class="relative truncate">{{ item.name }}</span>
      </component>
      <span class="w-16 shrink-0 text-end tabular-nums text-muted-strong" aria-hidden="true">{{ fmt(item.value) }}</span>
    </li>
    </LpContextMenu>
    <li v-if="rest > 0" class="px-2 text-xs text-muted">{{ labels.more.replace("{n}", String(rest)) }}</li>
  </ul>
</template>
