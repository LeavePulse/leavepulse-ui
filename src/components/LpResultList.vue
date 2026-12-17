<script lang="ts">
/** The list's parts, for its `ui` prop, `lpConfig({ ui: { resultList } })` and `[data-part]` CSS. */
export type ResultListPart = "root" | "toolbar" | "filters" | "count" | "list" | "more"

export interface ResultListLabels extends Record<string, string> {
  search: string
  results: string
  filters: string
  resultCount: string
  loading: string
  loadMore: string
  error: string
  retry: string
  empty: string
  emptyHint: string
  clearFilters: string
  shortcutsGroup: string
  searchShortcut: string
}
</script>

<script setup lang="ts" generic="T">
/**
 * Search results to browse and pick from: a search field, the app's filters,
 * a count, the results as a list or a grid, and more of them on demand. What a
 * result looks like is the app's (`#item`; LpCatalogItem fits); the list does
 * the rest the same way everywhere.
 *
 *   <LpResultList v-model:query="query" :items="hits" :item-key="(h) => h.id"
 *     :loading="loading" :has-more="more" :error="error" infinite
 *     @load-more="next" @retry="search">
 *     <template #filters><LpSelect v-model="sort" :options="sorts" size="sm" /></template>
 *     <template #item="{ item, tabindex }"><LpCatalogItem v-bind="toItem(item)" :tabindex="tabindex" /></template>
 *   </LpResultList>
 *
 * Data in, events out: the app searches on `update:query`, sent `debounce` ms
 * after the last key (Enter sends at once), and hands the results back.
 *
 * Keyboard: "/" focuses the search; ↓ from it enters the results. The results
 * are one Tab stop (the one last focused): ↑ ↓ (and ← → in a grid) move,
 * Home / End jump, ↑ from the first line returns to the search, and moving
 * past the last one asks for more. Each result's root element is what takes
 * focus: give it tabindex from the slot.
 *
 * More: a Load more button while `hasMore`; with `infinite` it loads by itself
 * as the end scrolls into view. Loading shows rows shaped like results
 * (`#skeleton` for the app's shape); an error, a line with Try again; nothing
 * found, a hint and Clear filters when `filtered` (an `@clear` event).
 */
import { computed, nextTick, ref, watch } from "vue"
import { useHotkeys } from "../composables/useHotkeys"
import { useInView } from "../composables/useInView"
import { useLabels } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { useUi, type UiOverrides } from "../composables/useUi"
import { isHTMLElement } from "../composables/useView"
import LpAlert from "./LpAlert.vue"
import LpButton from "./LpButton.vue"
import LpEmptyState from "./LpEmptyState.vue"
import LpInput from "./LpInput.vue"
import LpShift from "./LpShift.vue"
import LpSkeleton from "./LpSkeleton.vue"
import { fillLabel } from "./menuText"
import { formatNumber } from "./format"

const props = withDefaults(
  defineProps<{
    items?: T[]
    /** A stable key per result. */
    itemKey: (item: T) => string | number
    /** How many results the whole search has, for the count line. */
    total?: number
    /** The first page (or a new search) is on its way: rows shaped like results stand in. */
    loading?: boolean
    /** A `@load-more` is in flight. */
    loadingMore?: boolean
    /** More results wait past the last one. */
    hasMore?: boolean
    /** Load more as the end of the list scrolls into view, not only on a press. */
    infinite?: boolean
    /** Why the last search failed; shown with Try again (`@retry`). */
    error?: string
    /** Filters are in force: nothing found offers Clear filters (`@clear`). */
    filtered?: boolean
    /** The search field (default true). Off, the list browses what it is given. */
    searchable?: boolean
    placeholder?: string
    /** Wait this many ms after the last key before `update:query`. Default 300. */
    debounce?: number
    /** `list` (rows) or `grid` (cards that wrap). */
    layout?: "list" | "grid"
    /** "/" focuses the search. Default true; off where two lists share a page. */
    hotkey?: boolean
    labels?: Partial<ResultListLabels>
    /** Classes for the parts: root, toolbar, filters, count, list, more. */
    ui?: UiOverrides<ResultListPart>
  }>(),
  { items: () => [], searchable: true, debounce: 300, layout: "list", hotkey: true },
)

const query = defineModel<string>("query", { default: "" })

const emit = defineEmits<{
  (e: "loadMore"): void
  (e: "retry"): void
  /** Clear filters was pressed. */
  (e: "clear"): void
}>()

defineSlots<{
  /** Draws one result. Bind `tabindex` on its root: that element takes the focus. */
  item?(props: { item: T; index: number; tabindex: number }): unknown
  /** Controls after the search field. */
  toolbar?(): unknown
  /** The app's filters, on the line with the count. */
  filters?(): unknown
  /** Replaces the nothing-found state. */
  empty?(props: { filtered: boolean; clear: () => void }): unknown
  /** One placeholder row while loading, drawn several times. */
  skeleton?(): unknown
}>()

const l = useLabels<ResultListLabels>(
  "resultList",
  {
    search: "Search",
    results: "Results",
    filters: "Filters",
    resultCount: "{count} results",
    loading: "Loading…",
    loadMore: "Load more",
    error: "Could not load the results",
    retry: "Try again",
    empty: "Nothing found",
    emptyHint: "Try other words or fewer filters.",
    clearFilters: "Clear filters",
    shortcutsGroup: "Results",
    searchShortcut: "Search",
  },
  () => props.labels,
)
const locale = useLocale()

/* --- search: typed now, sent after a pause --- */
const draft = ref(query.value)
let timer: ReturnType<typeof setTimeout> | undefined
watch(query, (value) => {
  if (value !== draft.value) draft.value = value
})
watch(draft, (value) => {
  clearTimeout(timer)
  if (value === query.value) return
  timer = setTimeout(() => (query.value = value), props.debounce)
})
function sendNow() {
  clearTimeout(timer)
  if (draft.value !== query.value) query.value = draft.value
}

const search = ref<InstanceType<typeof LpInput> | null>(null)
useHotkeys(
  () => [
    {
      key: "/",
      help: { group: l.value.shortcutsGroup, label: l.value.searchShortcut },
      handler: () => {
        search.value?.focus()
        search.value?.select()
      },
    },
  ],
  { enabled: () => props.hotkey && props.searchable },
)

const clear = () => emit("clear")
const countText = computed(() => {
  const count = props.total ?? (props.hasMore ? undefined : props.items.length)
  return count === undefined ? "" : fillLabel(l.value.resultCount, { count: formatNumber(count, locale.value) })
})

/* One Tab stop for the list: the result last focused, else the first. */
const active = ref(0)
watch(
  () => props.items.length,
  (length) => {
    if (active.value >= length) active.value = Math.max(0, length - 1)
  },
)

const listEl = ref<HTMLElement | null>(null)
const rows = () => [...(listEl.value?.querySelectorAll<HTMLElement>(":scope > [data-lp-result] > :first-child") ?? [])]

function focusRow(index: number) {
  const all = rows()
  all[Math.max(0, Math.min(all.length - 1, index))]?.focus()
}

function onFocusIn(event: FocusEvent) {
  const at = isHTMLElement(event.target) ? rows().indexOf(event.target) : -1
  if (at >= 0) active.value = at
}

function onListKeydown(event: KeyboardEvent) {
  const all = rows()
  const at = isHTMLElement(event.target) ? all.indexOf(event.target) : -1
  if (at < 0) return
  const grid = props.layout === "grid"
  const columns = grid ? columnsOf(all) : 1
  const step =
    event.key === "ArrowDown" ? columns
    : event.key === "ArrowUp" ? -columns
    : grid && event.key === "ArrowRight" ? 1
    : grid && event.key === "ArrowLeft" ? -1
    : 0
  let to = -1
  if (step) to = at + step
  else if (event.key === "Home") to = 0
  else if (event.key === "End") to = all.length - 1
  else return
  if (to < 0 && event.key === "ArrowUp" && at < columns && props.searchable) {
    // Above the first line is the search field.
    event.preventDefault()
    search.value?.focus()
    return
  }
  if (to < 0 || to >= all.length) {
    if (step > 0 && props.hasMore && !props.loadingMore) emit("loadMore")
    event.preventDefault()
    return
  }
  event.preventDefault()
  focusRow(to)
}

/* How many cards sit on a line: those sharing the first one's top. */
function columnsOf(all: HTMLElement[]): number {
  const top = all[0]?.offsetTop
  let n = 0
  while (n < all.length && all[n]!.offsetTop === top) n++
  return Math.max(1, n)
}

function onSearchKeydown(event: KeyboardEvent) {
  if (event.key === "Enter") sendNow()
  else if (event.key === "ArrowDown" && props.items.length) {
    event.preventDefault()
    sendNow()
    void nextTick(() => focusRow(active.value))
  }
}

/* --- more --- */
const { el: sentinel, inView } = useInView({ rootMargin: "240px", idle: false })
const canLoadMore = computed(() => props.hasMore && !props.loading && !props.loadingMore && !props.error)
watch([inView, canLoadMore], ([seen, can]) => {
  if (props.infinite && seen && can) emit("loadMore")
})

const ui = useUi<ResultListPart>(
  "resultList",
  () => ({
    root: "flex min-w-0 flex-col gap-3",
    toolbar: "flex flex-wrap items-center gap-2",
    filters: "flex flex-wrap items-center gap-x-3 gap-y-2",
    count: "text-xs text-muted",
    list: props.layout === "grid" ? "grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(15rem,1fr))]" : "flex flex-col gap-1",
    more: "flex justify-center pt-1",
  }),
  () => props.ui,
)
</script>

<template>
  <section :class="ui.root" :aria-label="l.results" data-lp-result-list>
    <div v-if="searchable || $slots.toolbar" :class="ui.toolbar" data-part="toolbar">
      <LpInput
        v-if="searchable"
        ref="search"
        v-model="draft"
        class="min-w-48 flex-1"
        type="search"
        icon="lucide:search"
        clearable
        :placeholder="placeholder ?? l.search"
        :aria-label="placeholder ?? l.search"
        :aria-keyshortcuts="hotkey ? '/' : undefined"
        @keydown="onSearchKeydown"
      />
      <slot name="toolbar" />
    </div>

    <div :class="ui.filters" data-part="filters" role="group" :aria-label="l.filters">
      <slot name="filters" />
      <span class="flex-1" />
      <span :class="ui.count" data-part="count" aria-live="polite">{{ loading ? "" : countText }}</span>
    </div>

    <LpShift axis="height">
      <!-- First page on its way: rows shaped like results, so the list lands once. -->
      <div v-if="loading && !items.length" key="loading" :class="ui.list" aria-busy="true" :aria-label="l.loading">
        <div v-for="n in 6" :key="n" aria-hidden="true">
          <slot name="skeleton">
            <div class="flex gap-3 p-2.5">
              <LpSkeleton class="size-11" rounded="card" />
              <div class="flex-1 space-y-2 pt-0.5">
                <LpSkeleton class="h-3.5 w-2/5" />
                <LpSkeleton class="h-3 w-11/12" />
                <LpSkeleton class="h-3 w-1/3" />
              </div>
            </div>
          </slot>
        </div>
      </div>

      <div v-else-if="error && !items.length" key="error" data-lp-result-error>
        <LpEmptyState icon="lucide:octagon-alert" :title="l.error" :description="error">
          <LpButton variant="soft" icon="lucide:refresh-cw" @click="emit('retry')">{{ l.retry }}</LpButton>
        </LpEmptyState>
      </div>

      <div v-else-if="!items.length" key="empty" data-part="empty">
        <slot name="empty" :filtered="!!filtered" :clear="clear">
          <LpEmptyState icon="lucide:search-x" :title="l.empty" :description="l.emptyHint">
            <LpButton v-if="filtered" variant="soft" icon="lucide:filter-x" @click="clear">{{ l.clearFilters }}</LpButton>
          </LpEmptyState>
        </slot>
      </div>

      <div v-else key="items">
        <ul
          ref="listEl"
          :class="[ui.list, 'transition-opacity duration-fast motion-reduce:transition-none', loading ? 'opacity-60' : '']"
          data-part="list"
          :aria-busy="loading ? 'true' : undefined"
          @keydown="onListKeydown"
          @focusin="onFocusIn"
        >
          <li v-for="(item, index) in items" :key="itemKey(item)" class="min-w-0" data-lp-result>
            <slot name="item" :item="item" :index="index" :tabindex="index === active ? 0 : -1" />
          </li>
        </ul>

        <LpAlert v-if="error" variant="danger" class="mt-2" :title="l.error">
          {{ error }}
          <LpButton class="ml-2" size="xs" variant="soft" icon="lucide:refresh-cw" @click="emit('retry')">{{ l.retry }}</LpButton>
        </LpAlert>

        <div v-if="hasMore" ref="sentinel" :class="ui.more" data-part="more">
          <div v-if="infinite && loadingMore" class="flex w-full flex-col gap-1" aria-busy="true" :aria-label="l.loading">
            <div v-for="n in 2" :key="n" aria-hidden="true">
              <slot name="skeleton">
                <div class="flex gap-3 p-2.5">
                  <LpSkeleton class="size-11" rounded="card" />
                  <div class="flex-1 space-y-2 pt-0.5"><LpSkeleton class="h-3.5 w-2/5" /><LpSkeleton class="h-3 w-4/5" /></div>
                </div>
              </slot>
            </div>
          </div>
          <LpButton v-else variant="muted" size="sm" :loading="loadingMore" :disabled="!!error" @click="emit('loadMore')">{{ l.loadMore }}</LpButton>
        </div>
      </div>
    </LpShift>
  </section>
</template>
