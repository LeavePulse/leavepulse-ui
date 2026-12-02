<script lang="ts">
/** The fact list's parts, for its `ui` prop, `lpConfig({ ui: { paletteFacts } })` and `[data-part]` CSS. */
export type PaletteFactsPart = "root" | "title" | "list" | "row" | "dot" | "icon" | "label" | "name" | "hint" | "value"
</script>

<script setup lang="ts">
/*
 * A short list of facts in a palette preview: a label, and what it is set to
 * now. The tabs of a page, the fields of a settings section, a person's
 * standing, the instance a world belongs to. An icon or a colour dot leads
 * each row; `current` marks the one in effect.
 *
 *   <LpPaletteFacts
 *     title="Now"
 *     :items="[
 *       { icon: 'lucide:server', label: 'Instance', value: 'Survival' },
 *       { color: '#5865f2', label: 'Role colour', value: '#5865F2', mono: true },
 *     ]"
 *   />
 *
 * Values roll when they change while the row is on screen (a theme picked
 * with keepOpen, a count that refreshed), through LpRollingText. The `value`
 * slot draws a value of the app's own (chips, a switch) instead.
 */
import HighlightText from "./HighlightText.vue"
import LpIcon from "./LpIcon.vue"
import LpRollingText from "./LpRollingText.vue"
import LpSkeleton from "./LpSkeleton.vue"
import type { PaletteFact } from "./commandPalette"
import { computed } from "vue"
import { useUi, type UiOverrides } from "../composables/useUi"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

const props = withDefaults(
  defineProps<{
    items: PaletteFact[]
    loading?: boolean
    /** Small heading over the list. */
    title?: string
    /** Plain rows instead of soft tiles, for a list read as text. */
    plain?: boolean
    /**
     * Classes for the parts: root, title (the small heading), list, row (one
     * fact), dot (its colour), icon, label (name and hint), name, hint, value.
     */
    ui?: UiOverrides<PaletteFactsPart>
    /**
     * Right-click menu: over a row, Copy value and Copy with label; Copy all
     * (every row, a line each), then `menuItems`. Default on; false leaves
     * the browser's own.
     */
    menu?: boolean
    /** The app's actions, below the copies. Given, the list is also a Tab stop, so Shift+F10 reaches them. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { plain: false, menu: true },
)
const ui = useUi<PaletteFactsPart>(
  "paletteFacts",
  () => ({
    root: "lp-palette-facts",
    title: "lp-palette-facts__title",
    list: "lp-palette-facts__list",
    row: "lp-palette-facts__row",
    dot: "lp-palette-facts__dot",
    icon: "lp-palette-facts__icon",
    label: "lp-palette-facts__label",
    name: "lp-palette-facts__name",
    hint: "lp-palette-facts__hint",
    value: "lp-palette-facts__value",
  }),
  () => props.ui,
)
const shown = computed(() => props.loading && !props.items.length ? Array.from({ length: 3 }, () => ({ label: "", value: "—" } as PaletteFact)) : props.items)

defineSlots<{
  value?: (props: { item: PaletteFact; index: number }) => unknown
}>()

const valueOf = (item: PaletteFact) => (item.value === undefined ? "" : String(item.value))
const { host, tabindex, mark, ring } = useReadingMenu<PaletteFact | undefined>({
  yields: false,
  menu: () => props.menu && !props.loading,
  menuItems: () => props.menuItems,
  title: () => props.title,
  context: (event) => props.items[Number((event.target as Element | null)?.closest?.("[data-fact]")?.getAttribute("data-fact") ?? -1)],
  items: (b, item) => {
    const t = b.labels.value
    return [
      ...(item ? [b.copyItem(valueOf(item), t.copyValue), b.copyItem(`${item.label}: ${valueOf(item)}`, t.copyWithLabel)] : []),
      b.copyItem(props.items.map((it) => `${it.label}: ${valueOf(it)}`).join("\n"), t.copyAll),
    ]
  },
})
</script>

<template>
  <section
    :class="[ui.root, { 'lp-palette-facts--plain': plain }, ring]"
    :aria-busy="loading || undefined"
    :tabindex="tabindex"
    :data-lp-menu-host="mark"
    data-part="root"
    data-lp-palette-facts
    @contextmenu="host.onContextMenu"
  >
    <p v-if="title" :class="ui.title" data-part="title">{{ title }}</p>
    <ul :class="ui.list" data-part="list">
      <li
        v-for="(item, index) in shown"
        :key="index"
        :class="[ui.row, { 'is-current': item.current }]"
        :data-fact="index"
        data-part="row"
        :aria-current="item.current || undefined"
      >
        <span v-if="item.color" :class="ui.dot" data-part="dot" :style="{ background: item.color }" />
        <LpIcon v-else-if="item.icon" :name="item.icon" :size="15" :class="ui.icon" data-part="icon" />
        <span :class="ui.label" data-part="label">
          <span :class="ui.name" data-part="name"><LpSkeleton v-if="loading && !item.label" class="h-3 w-24" /><HighlightText v-else :text="item.label" /></span>
          <span v-if="item.hint?.length" :class="ui.hint" data-part="hint"><HighlightText :text="item.hint" /></span>
        </span>
        <span
          v-if="loading || item.value !== undefined && item.value !== '' || $slots.value"
          :class="[ui.value, { 'lp-palette-facts__value--mono': item.mono }]"
          data-part="value"
        >
          <LpSkeleton v-if="loading" class="h-3 w-16 max-w-full" />
          <slot v-else name="value" :item="item" :index="index">
            <LpRollingText v-if="item.value !== undefined" :value="item.value" align="end" />
          </slot>
        </span>
      </li>
    </ul>
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </section>
</template>

<style scoped>
.lp-palette-facts {
  min-width: 0;
}
.lp-palette-facts__title {
  margin: 0 0 0.4rem;
  color: var(--color-muted);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.lp-palette-facts__list {
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.lp-palette-facts__row {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 0.6rem;
  padding: 0.4rem 0.6rem;
  border-radius: var(--radius-control);
  background: color-mix(in srgb, var(--color-ink) 3%, transparent);
  color: var(--color-ink);
  font-size: 0.8125rem;
  transition: background-color var(--duration-fast, 150ms) ease;
}
.lp-palette-facts--plain .lp-palette-facts__row {
  padding: 0.15rem 0;
  background: transparent;
}
.lp-palette-facts__row.is-current {
  background: var(--color-brand-soft);
}
.lp-palette-facts--plain .lp-palette-facts__row.is-current {
  background: transparent;
  color: var(--color-brand);
}
.lp-palette-facts__icon {
  flex-shrink: 0;
  color: var(--color-muted);
  transition: color var(--duration-fast, 150ms) ease;
}
.is-current .lp-palette-facts__icon {
  color: var(--color-brand);
}
.lp-palette-facts__dot {
  width: 0.55rem;
  height: 0.55rem;
  flex-shrink: 0;
  margin: 0 0.15rem;
  border-radius: 9999px;
  box-shadow: 0 0 0 1px var(--color-line);
}
.lp-palette-facts__label {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
}
.lp-palette-facts__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lp-palette-facts__hint {
  margin-top: 1px;
  color: var(--color-muted);
  font-size: 0.75rem;
  line-height: 1.45;
}
.lp-palette-facts__value {
  display: inline-flex;
  min-width: 0;
  max-width: 55%;
  flex-shrink: 0;
  justify-content: flex-end;
  overflow: hidden;
  color: var(--color-muted);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.lp-palette-facts__value :deep(.lp-roll) {
  max-width: 100%;
}
.lp-palette-facts__value--mono {
  font-family: var(--font-mono, ui-monospace, monospace);
}
</style>
