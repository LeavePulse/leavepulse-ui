<script lang="ts">
// The consumer's class merges with the root's own.
export default { inheritAttrs: false }

/** The filter bar's parts, for its `ui` prop, `lpConfig({ ui: { filterBar } })` and `[data-part]` CSS. */
export type FilterBarPart = "root" | "strip" | "search" | "chips" | "chip" | "end"

/** Wording of the filter bar. `{label}` is a filter's name. */
export interface FilterBarLabels extends Record<string, string> {
  search: string
  /** The button that holds the filters without a button of their own. */
  filters: string
  /** Clears every filter. */
  reset: string
  /** The first item of a one-choice filter: no filtering. */
  any: string
  /** A chip's remove button. */
  remove: string
}

export const FILTER_BAR_LABELS: FilterBarLabels = {
  search: "Search",
  filters: "Filters",
  reset: "Reset",
  any: "Any",
  remove: "Remove filter {label}",
}
</script>

<script setup lang="ts">
/*
 * Search, filters and the view in one strip, with no more than about five
 * controls in sight: the search field, a button for each of the one or two
 * filters used every time (`inline`), a "Filters" button with the rest, and
 * the view switch on the right. A set filter shows as a chip with its value
 * and a cross, and "Reset" clears them all.
 *
 *   <LpFilterBar
 *     v-model="filters" v-model:search="query"
 *     :filters="[
 *       { key: 'status', label: 'Status', inline: true, options: [...] },
 *       { key: 'branch', label: 'Branch', kind: 'many', options: [...] },
 *       { key: 'mine', label: 'Only mine', kind: 'toggle' },
 *     ]"
 *   >
 *     <template #view><LpSegmented v-model="view" :options="views" size="sm" /></template>
 *   </LpFilterBar>
 *
 * It replaces the rows of fields above a list (three searches, a period, two
 * selects and a segmented control before the first entry): the list starts
 * right under one line. The filters are data, so the "Filters" menu, the
 * chips and the count on the button never disagree. A filter's value lives in
 * the `v-model` object under its `key`; the bar never filters anything itself.
 */
import { computed } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpBadge from "./LpBadge.vue"
import LpButton from "./LpButton.vue"
import LpCollapse from "./LpCollapse.vue"
import LpDropdownMenu from "./LpDropdownMenu.vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpInput from "./LpInput.vue"
import LpNumberFlow from "./LpNumberFlow.vue"
import {
  activeCount,
  clearAll,
  clearFilter,
  filterChips,
  inlineFilters,
  isSet,
  menuFilters,
  pick,
  valueText,
  type FilterBarFilter,
  type FilterBarValue,
} from "./filterBar"

const props = withDefaults(
  defineProps<{
    /** The set filters, by key (v-model). */
    modelValue?: FilterBarValue
    /** The search text (v-model:search). Unbound and `searchable` off, there is no field. */
    search?: string
    filters?: FilterBarFilter[]
    /** Show the search field. */
    searchable?: boolean
    searchPlaceholder?: string
    /** How many `inline` filters get a button of their own; the rest join the menu. */
    maxInline?: number
    /** Show a chip for each set filter from the "Filters" menu (and Reset) under the strip; inline buttons wear their own value. */
    chips?: boolean
    size?: "sm" | "md"
    labels?: Partial<FilterBarLabels>
    /** Classes for the parts: root, strip (the line of controls), search, chips (their row), chip, end (the view and actions). */
    ui?: UiOverrides<FilterBarPart>
  }>(),
  { modelValue: () => ({}), filters: () => [], searchable: true, maxInline: 2, chips: true, size: "sm" },
)

const emit = defineEmits<{
  (e: "update:modelValue", value: FilterBarValue): void
  (e: "update:search", value: string): void
}>()

defineSlots<{
  /** A view switch (list / table), on the right of the strip. */
  view?: () => unknown
  /** Anything else on the right: an export, a period chip. Keep it short. */
  actions?: () => unknown
}>()

const text = useLabels<FilterBarLabels>("filterBar", FILTER_BAR_LABELS, () => props.labels)

const inline = computed(() => inlineFilters(props.filters, props.maxInline))
const rest = computed(() => menuFilters(props.filters, props.maxInline))
const restActive = computed(() => activeCount(rest.value, props.modelValue))
/* Chips for the filters in the menu: an inline filter's button already wears its value. */
const chipList = computed(() => (props.chips ? filterChips(rest.value, props.modelValue) : []))
const anySet = computed(() => activeCount(props.filters, props.modelValue) > 0)

const set = (next: FilterBarValue) => emit("update:modelValue", next)

/** The choices of one filter as menu items: ticks for `many`, one-of for `one` with "Any" first. */
function optionItems(filter: FilterBarFilter): ContextMenuItemDef[] {
  const value = props.modelValue[filter.key]
  const options = filter.options ?? []
  if (filter.kind === "many") {
    const on = Array.isArray(value) ? value : []
    return options.map((o) => ({ label: o.label, icon: o.icon, swatch: o.swatch, checked: on.includes(o.value), onSelect: () => set(pick(props.modelValue, filter, o.value)) }))
  }
  return [
    { label: text.value.any, selected: !isSet(value), onSelect: () => set(clearFilter(props.modelValue, filter)) },
    ...options.map((o, i) => ({
      label: o.label,
      icon: o.icon,
      swatch: o.swatch,
      selected: value === o.value,
      separatorBefore: i === 0,
      onSelect: () => set(pick(props.modelValue, filter, value === o.value ? undefined : o.value)),
    })),
  ]
}

/* The "Filters" menu: a toggle is a tick, a filter with options a submenu. */
const menuItems = computed<ContextMenuItemDef[]>(() => [
  ...rest.value.map((f): ContextMenuItemDef =>
    f.kind === "toggle"
      ? { label: f.label, icon: f.icon, checked: !!props.modelValue[f.key], onSelect: () => set(pick(props.modelValue, f)) }
      : { label: isSet(props.modelValue[f.key]) ? `${f.label}: ${valueText(f, props.modelValue[f.key])}` : f.label, icon: f.icon, children: optionItems(f) },
  ),
  ...(anySet.value ? [{ label: text.value.reset, icon: "lucide:rotate-ccw", separatorBefore: true, onSelect: () => set(clearAll(props.modelValue, props.filters)) }] : []),
])

const inlineLabel = (f: FilterBarFilter) => {
  const value = props.modelValue[f.key]
  if (f.kind === "toggle" || !isSet(value)) return f.label
  return `${f.label}: ${valueText(f, value)}`
}

const removeLabel = (label: string) => text.value.remove.replace("{label}", label)

const ui = useUi<FilterBarPart>(
  "filterBar",
  () => ({
    root: "flex min-w-0 flex-col",
    strip: "flex min-w-0 flex-wrap items-center gap-2",
    search: "min-w-48 max-w-sm flex-1",
    chips: "flex min-w-0 flex-wrap items-center gap-1.5 pt-2",
    chip: "",
    end: "ml-auto flex shrink-0 items-center gap-2",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: restAttrs } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div v-bind="restAttrs" :class="rootClass" data-lp-filter-bar data-part="root">
    <div :class="ui.strip" data-part="strip">
      <LpInput
        v-if="searchable"
        :model-value="search ?? ''"
        :size="size"
        icon="lucide:search"
        clearable
        type="search"
        enterkeyhint="search"
        :placeholder="searchPlaceholder ?? text.search"
        :aria-label="searchPlaceholder ?? text.search"
        :class="ui.search"
        data-part="search"
        @update:model-value="(v: string) => emit('update:search', v)"
      />
      <template v-for="f in inline" :key="f.key">
        <LpButton
          v-if="f.kind === 'toggle'"
          :size="size"
          :variant="modelValue[f.key] ? 'soft' : 'ghost'"
          :icon="f.icon"
          :pressed="!!modelValue[f.key]"
          data-lp-filter
          :data-key="f.key"
          @click="set(pick(modelValue, f))"
        >{{ f.label }}</LpButton>
        <LpDropdownMenu v-else :items="optionItems(f)" :title="f.label" align="start">
          <template #trigger>
            <LpButton :size="size" :variant="isSet(modelValue[f.key]) ? 'soft' : 'ghost'" :icon="f.icon" icon-end="lucide:chevron-down" data-lp-filter :data-key="f.key">
              {{ inlineLabel(f) }}
            </LpButton>
          </template>
        </LpDropdownMenu>
      </template>
      <LpDropdownMenu v-if="rest.length" :items="menuItems" :title="text.filters" align="start">
        <template #trigger>
          <LpButton :size="size" :variant="restActive ? 'soft' : 'ghost'" icon="lucide:sliders-horizontal" data-lp-filter-menu>
            {{ text.filters }}
            <Transition
              enter-from-class="opacity-0 scale-75"
              enter-active-class="transition-[opacity,transform] duration-(--duration-medium) ease-[var(--ease-settle)] motion-reduce:transition-none"
              leave-active-class="transition-[opacity,transform] duration-(--duration-fast) ease-[var(--ease-emphasized)] motion-reduce:transition-none"
              leave-to-class="opacity-0 scale-75"
            >
              <span v-if="restActive" class="ml-0.5 grid min-w-5 place-items-center rounded-pill bg-ink/[0.1] px-1 text-xs tabular-nums" data-lp-filter-count :data-count="restActive">
                <LpNumberFlow :value="restActive" :animate-on-mount="false" />
              </span>
            </Transition>
          </LpButton>
        </template>
      </LpDropdownMenu>
      <div v-if="$slots.view || $slots.actions" :class="ui.end" data-part="end">
        <slot name="actions" />
        <slot name="view" />
      </div>
    </div>
    <LpCollapse v-if="chips" :open="chipList.length > 0">
    <TransitionGroup
      tag="div"
      :class="ui.chips"
      data-part="chips"
      enter-from-class="opacity-0 scale-90"
      enter-active-class="transition-[opacity,transform] duration-(--duration-fast) ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      leave-active-class="transition-[opacity,transform] duration-(--duration-fast) ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      leave-to-class="opacity-0 scale-90"
      move-class="transition-transform duration-(--duration-fast) ease-[var(--ease-emphasized)]"
    >
      <LpBadge
        v-for="c in chipList"
        :key="c.key"
        tone="neutral"
        size="md"
        removable
        :remove-label="removeLabel(c.label)"
        :class="ui.chip"
        data-part="chip"
        :data-key="c.key"
        @remove="set(clearFilter(modelValue, filters.find((f) => f.key === c.key)!))"
      >{{ c.text }}</LpBadge>
      <LpButton
        v-if="anySet"
        key="__reset"
        size="xs"
        variant="ghost"
        data-lp-filter-reset
        @click="set(clearAll(modelValue, filters))"
      >{{ text.reset }}</LpButton>
    </TransitionGroup>
    </LpCollapse>
  </div>
</template>
