<script lang="ts">
export interface TableFilterOption {
  value: unknown
  label: string
  /** Rows holding the value; omitted when unknown (a server-backed table). */
  count?: number
}

export interface TableFilterLabels {
  search: string
  all: string
  none: string
  invert: string
  only: string
  onlyShown: string
  addShown: string
  noValues: string
}

/** The column filter's parts, for its `ui` prop, `lpConfig({ ui: { tableFilter } })` and `[data-part]` CSS. */
export type TableFilterPart = "root" | "search" | "actions" | "action" | "list" | "item" | "label" | "count" | "only" | "empty"
</script>

<script setup lang="ts">
/*
 * The value filter of one LpTable column, opened from the funnel in its
 * header. Built for columns with many values: a search narrows the LIST
 * without touching what is ticked, "Only" next to a value shows just that one
 * in a click, and after a search the matches can be taken as a whole.
 */
import { computed, ref } from "vue"
import LpCheckbox from "./LpCheckbox.vue"
import LpInput from "./LpInput.vue"
import LpShift from "./LpShift.vue"
import { usePaintSelect } from "../composables/usePaintSelect"
import { useUi, type UiOverrides } from "../composables/useUi"
import { hideAllValues, invertHidden, matchesQuery, onlyValues, settleHidden, showsNothing, unhideValues } from "./tableFilter"
import PanelScrollbar from "./PanelScrollbar.vue"

const props = defineProps<{
  options: TableFilterOption[]
  hidden: ReadonlySet<unknown>
  labels: TableFilterLabels
  /**
   * Classes for the filter's parts: root, search (the search field), actions
   * (the row of bulk buttons), action (one of them), list (the scrolling list
   * of values), item (a value's row), label (its name), count (rows holding
   * it), only (its "Only" button), empty (the "no values" line).
   */
  ui?: UiOverrides<TableFilterPart>
}>()

const emit = defineEmits<{ (e: "update:hidden", value: Set<unknown>): void }>()

/** Past this many values a list is easier searched than scanned. */
const SEARCH_FROM = 8

const query = ref("")
const values = computed(() => props.options.map((o) => o.value))
const shown = computed(() => props.options.filter((o) => matchesQuery(o.label, query.value)))

/*
 * A column that shows nothing may name only the mark (a parent's
 * `showNothing()`), so every value it knows is counted hidden here: ticking
 * one then shows that one alone, not all the rest.
 */
const hiddenNow = computed<ReadonlySet<unknown>>(() =>
  showsNothing(props.hidden) ? new Set([...props.hidden, ...values.value]) : props.hidden,
)
const nothing = computed(() => showsNothing(hiddenNow.value))

/* Unticking the last value shows nothing, new values included; see settleHidden. */
function set(next: Set<unknown>) {
  emit("update:hidden", settleHidden(values.value, next))
}

function toggle(value: unknown) {
  const next = new Set(hiddenNow.value)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  set(next)
}

const list = ref<HTMLElement | null>(null)

/*
 * Press a value's tick and sweep down the list to tick or clear the run, the
 * same way rows of the table are painted. The selection here is the values
 * shown, so painting writes back the complement as the hidden set.
 */
const byKey = computed(() => new Map(props.options.map((o) => [String(o.value), o.value])))
const paint = usePaintSelect<unknown>({
  root: list,
  selection: () => values.value.filter((v) => !hiddenNow.value.has(v)),
  set: (shownValues) => {
    const keep = new Set(shownValues)
    set(new Set(values.value.filter((v) => !keep.has(v))))
  },
  resolve: (raw) => (byKey.value.has(raw) ? byKey.value.get(raw) : undefined),
})

/* Up and down walk the ticks, so a long list is not a long run of Tab. */
function onListKeydown(event: KeyboardEvent) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
  const boxes = [...(list.value?.querySelectorAll<HTMLElement>("[role=checkbox]") ?? [])]
  const at = boxes.indexOf(list.value?.ownerDocument.activeElement as HTMLElement)
  const next = boxes[at + (event.key === "ArrowDown" ? 1 : -1)]
  if (!next) return
  event.preventDefault()
  next.focus()
}

const ui = useUi<TableFilterPart>(
  "tableFilter",
  () => ({
    root: "flex flex-col gap-2",
    search: "",
    actions: "flex flex-wrap items-center gap-1",
    action:
      "rounded-control px-1.5 py-0.5 text-xs font-medium text-muted outline-none lp-state hover:bg-surface-soft hover:text-ink focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40",
    list: "-mx-1 flex max-h-64 flex-col overflow-y-auto overscroll-contain",
    item: "group/opt flex items-center gap-2 rounded-control px-1.5 py-1 transition-colors duration-fast select-none hover:bg-surface-soft",
    label: "truncate",
    count: "text-xs text-muted tabular-nums",
    only: "rounded-control px-1.5 py-0.5 text-xs font-medium text-brand opacity-0 outline-none transition-opacity duration-fast group-hover/opt:opacity-100 [@media(hover:none)]:opacity-100 hover:bg-brand-soft focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring",
    empty: "px-1.5 py-2 text-xs text-muted",
  }),
  () => props.ui,
)
</script>

<template>
  <div :class="ui.root" data-lp-table-filter data-part="root">
    <LpInput
      v-if="options.length >= SEARCH_FROM"
      v-model="query"
      size="sm"
      icon="lucide:search"
      clearable
      :placeholder="labels.search"
      :aria-label="labels.search"
      enterkeyhint="search"
      :class="ui.search || undefined"
    />

    <div :class="ui.actions" data-part="actions">
      <template v-if="query">
        <button
          type="button"
          :class="ui.action" data-part="action"
          :disabled="!shown.length"
          @click="set(onlyValues(values, shown.map((o) => o.value)))"
        >
          {{ labels.onlyShown.replace("{count}", String(shown.length)) }}
        </button>
        <button
          type="button"
          :class="ui.action" data-part="action"
          :disabled="!shown.length"
          @click="set(unhideValues(hiddenNow, shown.map((o) => o.value)))"
        >
          {{ labels.addShown.replace("{count}", String(shown.length)) }}
        </button>
      </template>
      <template v-else>
        <button type="button" :class="ui.action" data-part="action" :disabled="!hiddenNow.size" @click="set(new Set())">
          {{ labels.all }}
        </button>
        <button
          type="button"
          :class="ui.action" data-part="action"
          :disabled="nothing || !options.length"
          @click="set(hideAllValues(values))"
        >
          {{ labels.none }}
        </button>
        <button type="button" :class="ui.action" data-part="action" @click="set(invertHidden(values, hiddenNow))">
          {{ labels.invert }}
        </button>
      </template>
    </div>

    <LpShift>
      <div
        ref="list"
        :class="ui.list"
        data-part="list"
        @keydown="onListKeydown"
      >
        <PanelScrollbar />
        <div
          v-for="option in shown"
          :key="String(option.value)"
          :class="ui.item"
          data-part="item"
          :data-paint-key="String(option.value)"
        >
          <LpCheckbox
            :model-value="!hiddenNow.has(option.value)"
            class="min-w-0 flex-1"
            @pointerdown="paint.onPointerDown($event, option.value)"
            @update:model-value="toggle(option.value)"
          >
            <span :class="ui.label" data-part="label">{{ option.label }}</span>
          </LpCheckbox>
          <span v-if="option.count !== undefined" :class="ui.count" data-part="count">{{ option.count }}</span>
          <button
            type="button"
            :class="ui.only"
            data-part="only"
            @click="set(onlyValues(values, [option.value]))"
          >
            {{ labels.only }}
          </button>
        </div>
        <p v-if="!shown.length" :class="ui.empty" data-part="empty">{{ labels.noValues }}</p>
      </div>
    </LpShift>
  </div>
</template>
