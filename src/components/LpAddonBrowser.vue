<script lang="ts">
/** The browser's parts, for its `ui` prop, `lpConfig({ ui: { addonBrowser } })` and `[data-part]` CSS. */
export type AddonBrowserPart = "root" | "toolbar" | "filters" | "count" | "list" | "more"
</script>

<script setup lang="ts">
/*
 * A catalogue of add-ons to search and pick from: the search field, the
 * filters, the results as LpAddonHit rows or cards, and more of them on
 * demand.
 *
 *   <LpAddonBrowser
 *     v-model:query="query" v-model:filters="filters"
 *     :hits="hits" :loading="loading" :has-more="more" :error="error"
 *     :categories="categories" :sorts="sorts" :planned="plan.items.map(i => i.ref)"
 *     infinite
 *     @load-more="next" @retry="search" @open="profile" @toggle="addOrRemove"
 *   />
 *
 * Data in, events out: the app searches (on `update:query`, which waits
 * `debounce` ms after the last key, and `update:filters`) and hands the hits
 * back. Categories and the order are for that query; the side filter and the
 * "show not downloadable" switch are applied to the hits shown as well, so a
 * catalogue that cannot filter by them still reads right.
 *
 * More: a Load more button while `hasMore`; with `infinite` the button loads
 * by itself as it scrolls into view. Loading shows rows shaped like hits; an
 * error, a line saying so with Try again (`@retry`); nothing found, a hint
 * and Clear filters when filters are in force.
 *
 * Keyboard: "/" focuses the search (listed in the shortcuts reference); ↓
 * from the search goes to the first hit; ↑ ↓ (and ← → between cards), Home
 * and End move between hits, which are one Tab stop; Enter opens a hit and
 * Space puts it in the plan or takes it out. Each hit has its right-click
 * menu (LpAddonHit). A `#hit` slot draws a hit the app's way; give its root
 * `data-lp-addon-hit` (an LpAddonHit has it) to keep the arrow keys.
 */
import { computed, nextTick, ref, watch } from "vue"
import { useHotkeys } from "../composables/useHotkeys"
import { useInView } from "../composables/useInView"
import { useLabels } from "../composables/useLpConfig"
import { useUi, type UiOverrides } from "../composables/useUi"
import { isHTMLElement } from "../composables/useView"
import {
  ADDON_LABELS,
  DEFAULT_ADDON_FILTERS,
  activeAddonFilters,
  addonKey,
  addonMatches,
  clearAddonFilters,
  type AddonFilters,
  type AddonHit,
  type AddonLabels,
  type AddonOption,
  type AddonRef,
  type AddonSideFilter,
} from "./addons"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpAddonHit from "./LpAddonHit.vue"
import LpAlert from "./LpAlert.vue"
import LpButton from "./LpButton.vue"
import LpEmptyState from "./LpEmptyState.vue"
import LpInput from "./LpInput.vue"
import LpSegmented from "./LpSegmented.vue"
import LpSelect from "./LpSelect.vue"
import LpShift from "./LpShift.vue"
import LpSkeleton from "./LpSkeleton.vue"
import LpSwitch from "./LpSwitch.vue"
import { fillLabel } from "./menuText"
import { formatNumber } from "./format"

const props = withDefaults(
  defineProps<{
    hits?: AddonHit[]
    /** How many hits the whole search has, for the count line. */
    total?: number
    /** The first page (or a new search) is on its way: rows shaped like hits stand in. */
    loading?: boolean
    /** A `@load-more` is in flight. */
    loadingMore?: boolean
    /** More hits wait past the last one. */
    hasMore?: boolean
    /** Load more as the end of the list scrolls into view, not only on a press. */
    infinite?: boolean
    /** Why the last search failed; shown with Try again (`@retry`). */
    error?: string
    /** Categories to pick from; none, no category filter. */
    categories?: AddonOption[]
    /** Orders to pick from; none, no sort select. */
    sorts?: AddonOption[]
    /** Offer the Runs on (client / server) filter. Default true. */
    sideFilter?: boolean
    /** Offer the "show not downloadable" switch. Default true. */
    blockedFilter?: boolean
    /** Projects in the install plan: their hits read "In plan". */
    planned?: AddonRef[]
    /** Projects whose plan change is under way. */
    busy?: AddonRef[]
    /** Wait this many ms after the last key before `update:query`. Default 300. */
    debounce?: number
    /** `row` (a list) or `card` (a grid). */
    variant?: "row" | "card"
    /** "/" focuses the search. Default true; off where two browsers share a page. */
    hotkey?: boolean
    /** Show a category value the app's way ("kitchen-sink" → "Kitchen sink"). */
    categoryLabel?: (value: string) => string
    /** The app's own right-click entries for a hit. */
    hitMenu?: (hit: AddonHit) => ContextMenuItemDef[]
    labels?: Partial<AddonLabels>
    /** Classes for the parts: root, toolbar, filters, count, list, more. */
    ui?: UiOverrides<AddonBrowserPart>
  }>(),
  {
    hits: () => [],
    categories: () => [],
    sorts: () => [],
    sideFilter: true,
    blockedFilter: true,
    planned: () => [],
    busy: () => [],
    debounce: 300,
    variant: "row",
    hotkey: true,
  },
)

const query = defineModel<string>("query", { default: "" })
const filters = defineModel<AddonFilters>("filters", { default: () => ({ ...DEFAULT_ADDON_FILTERS }) })

const emit = defineEmits<{
  (e: "open", ref: AddonRef): void
  (e: "toggle", ref: AddonRef, next: boolean): void
  (e: "loadMore"): void
  (e: "retry"): void
  (e: "openSource", url: string, ref: AddonRef): void
}>()

defineSlots<{
  /** Draws one hit. Keep `data-lp-addon-hit` on its root for the arrow keys (an LpAddonHit has it). */
  hit?(props: { hit: AddonHit; inPlan: boolean; busy: boolean; open: () => void; toggle: () => void }): unknown
  /** Replaces the nothing-found state. */
  empty?(props: { filtered: boolean; clear: () => void }): unknown
  /** Extra controls at the end of the toolbar, after the search field. */
  toolbar?(): unknown
}>()

const l = useLabels("addons", ADDON_LABELS as AddonLabels, () => props.labels)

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
  { enabled: () => props.hotkey },
)

/* --- filters --- */
const setFilters = (patch: Partial<AddonFilters>) => (filters.value = { ...filters.value, ...patch })
const activeCount = computed(() => activeAddonFilters(filters.value))
function clear() {
  filters.value = clearAddonFilters(filters.value)
}
const sideOptions = computed(() => [
  { value: "any", label: l.value.sideAny },
  { value: "client", label: l.value.sideClient },
  { value: "server", label: l.value.sideServer },
])

/* --- the list --- */
const shown = computed(() => props.hits.filter((hit) => addonMatches(hit, filters.value)))
const plannedKeys = computed(() => new Set(props.planned.map(addonKey)))
const busyKeys = computed(() => new Set(props.busy.map(addonKey)))
const countText = computed(() => {
  const count = props.total ?? (props.hasMore ? undefined : shown.value.length)
  return count === undefined ? "" : fillLabel(l.value.resultCount, { count: formatNumber(count) })
})

/* One Tab stop for the list: the hit last focused, else the first. */
const active = ref(0)
watch(
  () => shown.value.length,
  (length) => {
    if (active.value >= length) active.value = Math.max(0, length - 1)
  },
)

const listEl = ref<HTMLElement | null>(null)
const rows = () => [...(listEl.value?.querySelectorAll<HTMLElement>("[data-lp-addon-hit]") ?? [])]

function focusRow(index: number) {
  const all = rows()
  const row = all[Math.max(0, Math.min(all.length - 1, index))]
  row?.focus()
}

function onFocusIn(event: FocusEvent) {
  const target = event.target
  if (!isHTMLElement(target) || !target.matches("[data-lp-addon-hit]")) return
  const at = rows().indexOf(target)
  if (at >= 0) active.value = at
}

function onListKeydown(event: KeyboardEvent) {
  const target = event.target
  if (!isHTMLElement(target) || !target.matches("[data-lp-addon-hit]")) return
  const all = rows()
  const at = all.indexOf(target)
  const grid = props.variant === "card"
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
  if (to < 0 && event.key === "ArrowUp" && at < columns) {
    // Above the first row is the search field.
    event.preventDefault()
    search.value?.focus()
    return
  }
  if (to < 0 || to >= all.length) {
    if (step > 0 && props.hasMore && !props.loadingMore) emit("loadMore")
    if (step) event.preventDefault()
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
  else if (event.key === "ArrowDown" && shown.value.length) {
    event.preventDefault()
    sendNow()
    void nextTick(() => focusRow(active.value))
  }
}

/* --- more --- */
const { el: sentinel, inView } = useInView({ rootMargin: "240px" })
const canLoadMore = computed(() => props.hasMore && !props.loading && !props.loadingMore && !props.error)
watch([inView, canLoadMore], ([seen, can]) => {
  if (props.infinite && seen && can) emit("loadMore")
})

const ui = useUi<AddonBrowserPart>(
  "addonBrowser",
  () => ({
    root: "flex min-w-0 flex-col gap-3",
    toolbar: "flex flex-wrap items-center gap-2",
    filters: "flex flex-wrap items-center gap-x-3 gap-y-2",
    count: "text-xs text-muted",
    list:
      props.variant === "card"
        ? "grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(15rem,1fr))]"
        : "flex flex-col gap-1",
    more: "flex justify-center pt-1",
  }),
  () => props.ui,
)
</script>

<template>
  <section :class="ui.root" :aria-label="l.results" data-lp-addon-browser>
    <div :class="ui.toolbar" data-part="toolbar">
      <LpInput
        ref="search"
        v-model="draft"
        class="min-w-48 flex-1"
        type="search"
        icon="lucide:search"
        clearable
        :placeholder="l.search"
        :aria-label="l.search"
        aria-keyshortcuts="/"
        @keydown="onSearchKeydown"
      />
      <slot name="toolbar" />
    </div>

    <div
      v-if="categories.length || sorts.length || sideFilter || blockedFilter"
      :class="ui.filters"
      data-part="filters"
      role="group"
      :aria-label="l.filters"
    >
      <LpSelect
        v-if="categories.length"
        class="min-w-44"
        size="sm"
        multiple
        clearable
        searchable
        :options="categories"
        :model-value="filters.categories"
        :placeholder="l.anyCategory"
        :aria-label="l.categories"
        @update:model-value="(value) => setFilters({ categories: (value as string[] | undefined) ?? [] })"
      />
      <LpSelect
        v-if="sorts.length"
        class="min-w-36"
        size="sm"
        :options="sorts"
        :model-value="filters.sort ?? sorts[0]?.value"
        :aria-label="l.sort"
        @update:model-value="(value) => setFilters({ sort: value as string | undefined })"
      />
      <LpSegmented
        v-if="sideFilter"
        size="sm"
        :options="sideOptions"
        :model-value="filters.side"
        :aria-label="l.side"
        @update:model-value="(value) => setFilters({ side: value as AddonSideFilter })"
      />
      <LpSwitch
        v-if="blockedFilter"
        :model-value="filters.showBlocked"
        :label="l.showBlocked"
        @update:model-value="(value) => setFilters({ showBlocked: !!value })"
      />
      <LpButton v-if="activeCount > 0" size="sm" variant="ghost" icon="lucide:filter-x" @click="clear">{{ l.clearFilters }}</LpButton>
      <span class="flex-1" />
      <span :class="ui.count" data-part="count" aria-live="polite">{{ loading ? "" : countText }}</span>
    </div>

    <LpShift axis="height">
      <!-- First page on its way: rows shaped like hits, so the list lands once. -->
      <div v-if="loading && !shown.length" key="loading" :class="ui.list" aria-busy="true" :aria-label="l.loading">
        <div v-for="n in 6" :key="n" class="flex gap-3 p-2.5" aria-hidden="true">
          <LpSkeleton class="size-11" rounded="card" />
          <div class="flex-1 space-y-2 pt-0.5">
            <LpSkeleton class="h-3.5 w-2/5" />
            <LpSkeleton class="h-3 w-11/12" />
            <LpSkeleton class="h-3 w-1/3" />
          </div>
        </div>
      </div>

      <div v-else-if="error && !shown.length" key="error" data-lp-addon-error>
        <LpEmptyState icon="lucide:octagon-alert" :title="l.error" :description="error">
          <LpButton variant="soft" icon="lucide:refresh-cw" @click="emit('retry')">{{ l.retry }}</LpButton>
        </LpEmptyState>
      </div>

      <div v-else-if="!shown.length" key="empty" data-part="empty">
        <slot name="empty" :filtered="activeCount > 0" :clear="clear">
          <LpEmptyState icon="lucide:search-x" :title="l.empty" :description="l.emptyHint">
            <LpButton v-if="activeCount > 0" variant="soft" icon="lucide:filter-x" @click="clear">{{ l.clearFilters }}</LpButton>
          </LpEmptyState>
        </slot>
      </div>

      <div v-else key="hits">
        <ul
          ref="listEl"
          :class="[ui.list, loading ? 'opacity-60 transition-opacity duration-fast motion-reduce:transition-none' : 'transition-opacity duration-fast motion-reduce:transition-none']"
          data-part="list"
          :aria-busy="loading ? 'true' : undefined"
          @keydown="onListKeydown"
          @focusin="onFocusIn"
        >
          <li v-for="(hit, index) in shown" :key="addonKey(hit.ref)" class="min-w-0">
            <slot
              name="hit"
              :hit="hit"
              :in-plan="plannedKeys.has(addonKey(hit.ref))"
              :busy="busyKeys.has(addonKey(hit.ref))"
              :open="() => emit('open', hit.ref)"
              :toggle="() => emit('toggle', hit.ref, !plannedKeys.has(addonKey(hit.ref)))"
            >
              <LpAddonHit
                :hit="hit"
                :variant="variant"
                :in-plan="plannedKeys.has(addonKey(hit.ref))"
                :busy="busyKeys.has(addonKey(hit.ref))"
                :category-label="categoryLabel"
                :menu-items="hitMenu?.(hit)"
                :labels="labels"
                :tabindex="index === active ? 0 : -1"
                @open="(r) => emit('open', r)"
                @toggle="(r, next) => emit('toggle', r, next)"
                @open-source="(url, r) => emit('openSource', url, r)"
              />
            </slot>
          </li>
        </ul>

        <LpAlert v-if="error" variant="danger" class="mt-2" :title="l.error">
          {{ error }}
          <LpButton class="ml-2" size="xs" variant="soft" icon="lucide:refresh-cw" @click="emit('retry')">{{ l.retry }}</LpButton>
        </LpAlert>

        <div v-if="hasMore" ref="sentinel" :class="ui.more" data-part="more">
          <div v-if="infinite && loadingMore" class="flex w-full flex-col gap-1" aria-busy="true" :aria-label="l.loading">
            <div v-for="n in 2" :key="n" class="flex gap-3 p-2.5" aria-hidden="true">
              <LpSkeleton class="size-11" rounded="card" />
              <div class="flex-1 space-y-2 pt-0.5"><LpSkeleton class="h-3.5 w-2/5" /><LpSkeleton class="h-3 w-4/5" /></div>
            </div>
          </div>
          <LpButton v-else variant="muted" size="sm" :loading="loadingMore" :disabled="!!error" @click="emit('loadMore')">{{ l.loadMore }}</LpButton>
        </div>
      </div>
    </LpShift>
  </section>
</template>
