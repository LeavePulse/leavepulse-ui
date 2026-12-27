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
  /** The search field over a long list of options. */
  find: string
  /** Under a `field` filter's control: empty it, and close the popover. */
  clear: string
  done: string
}

export const FILTER_BAR_LABELS: FilterBarLabels = {
  search: "Search",
  filters: "Filters",
  reset: "Reset",
  any: "Any",
  remove: "Remove filter {label}",
  find: "Search {label}",
  clear: "Clear",
  done: "Done",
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
 *       { key: 'who', label: 'Who', kind: 'field', text: (id) => nameOf(id) },
 *     ]"
 *   >
 *     <template #field-who="{ value, set }"><LpAutocomplete :model-value="value" :options="people" @update:model-value="set" /></template>
 *     <template #view><LpSegmented v-model="view" :options="views" size="sm" /></template>
 *   </LpFilterBar>
 *
 * A `field` filter is a control of the app's own: a person picker, a date
 * range. It is a row of the "Filters" menu (or an inline button) like any
 * other, opens its `#field-<key>` slot in a popover beside the bar, and once
 * set shows as a chip with the words its `text` gives. A filter with a long
 * list of options gets a search field at the top of its menu (`searchFrom`,
 * or its own `search`), matching labels and each option's `keywords`.
 *
 * It replaces the rows of fields above a list (three searches, a period, two
 * selects and a segmented control before the first entry): the list starts
 * right under one line. The filters are data, so the "Filters" menu, the
 * chips and the count on the button never disagree. A filter's value lives in
 * the `v-model` object under its `key`; the bar never filters anything itself.
 */
import { computed, ref } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { isNode } from "../composables/realm"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpBadge from "./LpBadge.vue"
import LpButton from "./LpButton.vue"
import LpCollapse from "./LpCollapse.vue"
import LpDropdownMenu from "./LpDropdownMenu.vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpInput from "./LpInput.vue"
import LpNumberFlow from "./LpNumberFlow.vue"
import LpPopover from "./LpPopover.vue"
import {
  activeCount,
  clearAll,
  clearFilter,
  filterChips,
  inlineFilters,
  isSet,
  menuFilters,
  pick,
  searchable as wantsSearch,
  setField,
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
    /** A filter with at least this many options gets a search field at the top of its menu; 0 never. */
    searchFrom?: number
    labels?: Partial<FilterBarLabels>
    /** Classes for the parts: root, strip (the line of controls), search, chips (their row), chip, end (the view and actions). */
    ui?: UiOverrides<FilterBarPart>
  }>(),
  { modelValue: () => ({}), filters: () => [], searchable: true, maxInline: 2, chips: true, size: "sm", searchFrom: 12 },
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
  /** A `field` filter's control, by its key: `set` writes its value into the bar's model, `close` closes the popover. */
  [key: `field-${string}`]: (props: { filter: FilterBarFilter; value: FilterBarValue[string]; set: (value: FilterBarValue[string]) => void; close: () => void }) => unknown
}>()

const text = useLabels<FilterBarLabels>("filterBar", FILTER_BAR_LABELS, () => props.labels)

const inline = computed(() => inlineFilters(props.filters, props.maxInline))
const rest = computed(() => menuFilters(props.filters, props.maxInline))
const restActive = computed(() => activeCount(rest.value, props.modelValue))
/* Chips for the filters in the menu: an inline filter's button already wears its value. */
const chipList = computed(() => (props.chips ? filterChips(rest.value, props.modelValue) : []))
const anySet = computed(() => activeCount(props.filters, props.modelValue) > 0)
const isOn = (f: FilterBarFilter) => isSet(props.modelValue[f.key], f)
const findLabel = (f: FilterBarFilter) => text.value.find.replace("{label}", f.label)

const set = (next: FilterBarValue) => emit("update:modelValue", next)

/** The choices of one filter as menu items: ticks for `many`, one-of for `one` with "Any" first. */
function optionItems(filter: FilterBarFilter): ContextMenuItemDef[] {
  const value = props.modelValue[filter.key]
  const options = filter.options ?? []
  if (filter.kind === "many") {
    const on = Array.isArray(value) ? value : []
    return options.map((o) => ({ label: o.label, icon: o.icon, swatch: o.swatch, keywords: o.keywords, checked: on.includes(o.value), onSelect: () => set(pick(props.modelValue, filter, o.value)) }))
  }
  return [
    { label: text.value.any, selected: !isSet(value), onSelect: () => set(clearFilter(props.modelValue, filter)) },
    ...options.map((o, i) => ({
      label: o.label,
      icon: o.icon,
      swatch: o.swatch,
      keywords: o.keywords,
      selected: value === o.value,
      separatorBefore: i === 0,
      onSelect: () => set(pick(props.modelValue, filter, value === o.value ? undefined : o.value)),
    })),
  ]
}

/*
 * A `field` filter's control opens in one popover, placed against what opened
 * it (its inline button, or the "Filters" button for a row of the menu). From
 * the menu it opens once the menu has closed and given its focus back, so the
 * focus the menu returns does not land outside the popover and close it.
 */
const editing = ref<FilterBarFilter | null>(null)
const fieldOpen = ref(false)
const fieldAnchor = ref<HTMLElement | null>(null)
const menuButton = ref<{ $el: HTMLElement } | null>(null)
let fromMenu: FilterBarFilter | null = null
function openField(f: FilterBarFilter, anchor: HTMLElement | null) {
  if (fieldOpen.value && editing.value?.key === f.key) return void (fieldOpen.value = false)
  editing.value = f
  fieldAnchor.value = anchor
  fieldOpen.value = true
}
function menuClosed(event: Event) {
  const f = fromMenu
  fromMenu = null
  if (!f) return
  event.preventDefault()
  openField(f, menuButton.value?.$el ?? null)
}
function keepForAnchor(event: Event) {
  const target = (event as CustomEvent<{ originalEvent?: Event }>).detail?.originalEvent?.target
  if (isNode(target) && fieldAnchor.value?.contains(target)) event.preventDefault()
}
function fieldClosed(event: Event) {
  event.preventDefault()
  fieldAnchor.value?.focus()
}
const fieldValue = computed(() => (editing.value ? props.modelValue[editing.value.key] : undefined))
const setFieldValue = (value: FilterBarValue[string]) => editing.value && set(setField(props.modelValue, editing.value, value))
const clearField = () => editing.value && set(clearFilter(props.modelValue, editing.value))
const closeField = () => void (fieldOpen.value = false)

const rowLabel = (f: FilterBarFilter) => (isOn(f) && f.kind !== "toggle" ? `${f.label}: ${valueText(f, props.modelValue[f.key])}` : f.label)

/* The "Filters" menu: a toggle is a tick, a filter with options a submenu, a field a row that opens its control. */
const menuItems = computed<ContextMenuItemDef[]>(() => [
  ...rest.value.map((f): ContextMenuItemDef =>
    f.kind === "toggle"
      ? { label: f.label, icon: f.icon, checked: !!props.modelValue[f.key], onSelect: () => set(pick(props.modelValue, f)) }
      : f.kind === "field"
        ? { label: `${rowLabel(f)}…`, icon: f.icon, onSelect: () => void (fromMenu = f) }
        : { label: rowLabel(f), icon: f.icon, search: wantsSearch(f, props.searchFrom) ? findLabel(f) : undefined, children: optionItems(f) },
  ),
  ...(anySet.value ? [{ label: text.value.reset, icon: "lucide:rotate-ccw", separatorBefore: true, onSelect: () => set(clearAll(props.modelValue, props.filters)) }] : []),
])

const inlineLabel = rowLabel

const removeLabel = (label: string) => text.value.remove.replace("{label}", label)

const ui = useUi<FilterBarPart>(
  "filterBar",
  () => ({
    root: "flex min-w-0 flex-col",
    strip: "flex min-w-0 flex-wrap items-center gap-2",
    // On a phone a search with several buttons after it takes a row of its own,
    // so they share the next one instead of the last being left there alone.
    search: `min-w-48 max-w-sm flex-1 ${inline.value.length + (rest.value.length ? 1 : 0) > 1 ? "max-sm:max-w-none max-sm:basis-full" : ""}`,
    chips: "flex min-w-0 flex-wrap items-center gap-1.5 pt-2",
    chip: "",
    end: "ml-auto flex max-w-full shrink-0 flex-wrap items-center gap-2 max-sm:ml-0",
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
        <LpButton
          v-else-if="f.kind === 'field'"
          :size="size"
          :variant="isOn(f) ? 'soft' : 'ghost'"
          :icon="f.icon"
          icon-end="lucide:chevron-down"
          :aria-expanded="fieldOpen && editing?.key === f.key"
          aria-haspopup="dialog"
          data-lp-filter
          :data-key="f.key"
          @click="(e: MouseEvent) => openField(f, e.currentTarget as HTMLElement)"
        >{{ inlineLabel(f) }}</LpButton>
        <LpDropdownMenu v-else :items="optionItems(f)" :title="f.label" :search="wantsSearch(f, searchFrom) ? findLabel(f) : undefined" align="start">
          <template #trigger>
            <LpButton :size="size" :variant="isOn(f) ? 'soft' : 'ghost'" :icon="f.icon" icon-end="lucide:chevron-down" data-lp-filter :data-key="f.key">
              {{ inlineLabel(f) }}
            </LpButton>
          </template>
        </LpDropdownMenu>
      </template>
      <LpDropdownMenu v-if="rest.length" :items="menuItems" :title="text.filters" align="start" @close-auto-focus="menuClosed">
        <template #trigger>
          <LpButton ref="menuButton" :size="size" :variant="restActive ? 'soft' : 'ghost'" icon="lucide:sliders-horizontal" data-lp-filter-menu>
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
      <LpPopover
        v-model:open="fieldOpen"
        :anchor="fieldAnchor"
        align="start"
        panel-class="w-auto min-w-64 max-w-[calc(100vw-1rem)]"
        :aria-label="editing?.label"
        data-lp-filter-field
        :data-key="editing?.key"
        @interact-outside="keepForAnchor"
        @close-auto-focus="fieldClosed"
      >
        <div v-if="editing" class="flex flex-col gap-3">
          <p class="text-sm font-medium text-ink">{{ editing.label }}</p>
          <slot :name="`field-${editing.key}`" :filter="editing" :value="fieldValue" :set="setFieldValue" :close="closeField" />
          <div class="flex justify-end gap-2">
            <LpButton v-if="isOn(editing)" size="xs" variant="ghost" data-lp-filter-clear @click="clearField">{{ text.clear }}</LpButton>
            <LpButton size="xs" variant="soft" data-lp-filter-done @click="closeField">{{ text.done }}</LpButton>
          </div>
        </div>
      </LpPopover>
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
