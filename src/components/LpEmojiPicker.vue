<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** One emoji: a character, or a picture (a server's own emoji). */
export interface EmojiItem {
  /** Stable key. */
  id: string
  /** Its name, read out and searched (":party_blob:", "thumbs up"). */
  label: string
  /** The character, for a standard emoji. */
  char?: string
  /** A picture, for a custom one. */
  url?: string
  /** More words a search finds it by. */
  keywords?: string[]
  /** Shown dimmed and not pickable (an emoji the account cannot use). */
  disabled?: boolean
}

/** A set of emoji (standard, a server's own, recent). `items` unset while it loads. */
export interface EmojiSet {
  id: string
  label: string
  items?: EmojiItem[]
  /** What the set shows when it has none (it loaded empty, or failed). */
  empty?: string
}

/** Wording of LpEmojiPicker. */
export type EmojiPickerLabels = {
  search: string
  /** The grid's name for a screen reader. */
  picker: string
  noResults: string
  loading: string
  /** A set without emoji and without its own `empty`. */
  empty: string
}
</script>

<script setup lang="ts">
/*
 * Pick an emoji: the picker LpReactions opens, on its own for a message
 * composer, a status or a reaction anywhere.
 *
 *   <LpEmojiPicker :sets="sets" v-model:set="tab" @pick="(e, { keep }) => insert(e, keep)" />
 *
 * - `sets` are the tabs (standard, a server's own emoji with pictures,
 *   recent); a set with `items` unset shows as loading, so the app loads it
 *   when `v-model:set` turns to it. The search looks through every set.
 * - A grid to the keyboard: arrows move (from the search, ↓ goes in; ↑ on
 *   the top row goes back), Enter picks, Enter in the search picks the first
 *   result. Shift with a click or Enter picks without closing (`keep`), so
 *   several go in at once; the app decides what keep means.
 * - `pressed` marks emoji already chosen (your reactions).
 */
import { computed, nextTick, ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { arrowFocus } from "../composables/spatialNav"
import LpInput from "./LpInput.vue"
import LpScrollArea from "./LpScrollArea.vue"
import LpSegmented from "./LpSegmented.vue"

const props = withDefaults(
  defineProps<{
    sets: EmojiSet[]
    /** Emoji already chosen, by id: shown pressed. */
    pressed?: string[]
    /** Show the search box. */
    searchable?: boolean
    columns?: number
    /** Most results a search lists. */
    limit?: number
    labels?: Partial<EmojiPickerLabels>
  }>(),
  { pressed: () => [], searchable: true, columns: 8, limit: 300 },
)
const emit = defineEmits<{ (e: "pick", item: EmojiItem, how: { keep: boolean }): void }>()
const set = defineModel<string>("set")
const labels = useLabels<EmojiPickerLabels>(
  "emojiPicker",
  { search: "Search emoji", picker: "Emoji", noResults: "Nothing found", loading: "Loading…", empty: "No emoji here" },
  () => props.labels,
)

const query = ref("")
const current = computed(() => props.sets.find((s) => s.id === set.value) ?? props.sets[0])
watch(
  () => props.sets.map((s) => s.id).join("|"),
  () => {
    if (!props.sets.some((s) => s.id === set.value)) set.value = props.sets[0]?.id
  },
  { immediate: true },
)

const shown = computed<EmojiItem[] | undefined>(() => {
  const needle = query.value.trim().toLowerCase()
  if (!needle) return current.value?.items
  const found: EmojiItem[] = []
  for (const s of props.sets)
    for (const item of s.items ?? []) {
      if ([item.label, ...(item.keywords ?? [])].some((w) => w.toLowerCase().includes(needle))) found.push(item)
      if (found.length >= props.limit) return found
    }
  return found
})
const message = computed(() => {
  if (query.value.trim()) return shown.value?.length ? "" : labels.value.noResults
  if (!current.value?.items) return labels.value.loading
  return current.value.items.length ? "" : (current.value.empty ?? labels.value.empty)
})

const grid = ref<HTMLElement | null>(null)
const searchField = ref<InstanceType<typeof LpInput> | null>(null)
const firstButton = () => grid.value?.querySelector<HTMLButtonElement>("button:not([disabled])")

function pick(item: EmojiItem, event: MouseEvent | KeyboardEvent) {
  if (item.disabled) return
  emit("pick", item, { keep: event.shiftKey })
}
function onGridKeydown(event: KeyboardEvent) {
  const scope = event.currentTarget as HTMLElement
  const before = scope.ownerDocument.activeElement
  if (!arrowFocus(event, scope)) return
  // Up from the top row goes back to the search, as from a list under a field.
  if (event.key === "ArrowUp" && scope.ownerDocument.activeElement === before && props.searchable) {
    ;(searchField.value?.$el as HTMLElement | undefined)?.querySelector("input")?.focus()
  }
}
function onSearchKeydown(event: KeyboardEvent) {
  if (event.key === "ArrowDown") {
    const first = firstButton()
    if (!first) return
    event.preventDefault()
    first.focus()
  } else if (event.key === "Enter") {
    const item = shown.value?.find((i) => !i.disabled)
    if (!item) return
    event.preventDefault()
    pick(item, event)
  }
}
// A new set or a search starts at the top.
const scroller = ref<InstanceType<typeof LpScrollArea> | null>(null)
watch([set, query], () => void nextTick(() => (scroller.value?.viewportEl as HTMLElement | null | undefined)?.scrollTo({ top: 0 })))

defineExpose({ focus: () => ((searchField.value?.$el as HTMLElement | undefined)?.querySelector("input") ?? firstButton())?.focus() })
const { class: rootClass, attrs: rest } = useMergedAttrs(() => "flex w-max max-w-full flex-col gap-2")
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-emoji-picker>
    <LpInput
      v-if="searchable"
      ref="searchField"
      v-model="query"
      size="sm"
      icon="lucide:search"
      clearable
      :placeholder="labels.search"
      :aria-label="labels.search"
      data-part="search"
      @keydown="onSearchKeydown"
    />
    <div v-if="sets.length > 1 && !query.trim()" class="-mx-0.5 overflow-x-auto px-0.5" data-part="sets">
      <LpSegmented v-model="set" size="sm" :options="sets.map((s) => ({ value: s.id, label: s.label }))" />
    </div>
    <LpScrollArea ref="scroller" class="max-h-64" fade>
      <p v-if="message" class="m-0 px-1 py-6 text-center text-sm text-muted" role="status">{{ message }}</p>
      <div
        v-else
        ref="grid"
        role="group"
        :aria-label="labels.picker"
        class="grid gap-0.5"
        :style="{ gridTemplateColumns: `repeat(${columns}, 2.25rem)` }"
        data-part="grid"
        @keydown="onGridKeydown"
      >
        <button
          v-for="(item, i) in shown"
          :key="item.id"
          type="button"
          class="grid size-9 place-items-center rounded-control text-xl outline-none transition-[background-color,scale] duration-[var(--duration-fast)] ease-[var(--ease-settle)] hover:scale-110 hover:bg-ink/[0.06] active:scale-95 focus-visible:bg-ink/[0.08] focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-35 animate-[rise-in_var(--duration-medium)_var(--ease-emphasized)_both] [--rise:6px] motion-reduce:animate-none"
          :class="pressed.includes(item.id) ? 'bg-brand-soft' : ''"
          :style="{ animationDelay: `${Math.min(i, 24) * 12}ms` }"
          :disabled="item.disabled"
          :aria-label="item.label"
          :aria-pressed="pressed.length ? (pressed.includes(item.id) ? 'true' : 'false') : undefined"
          :title="item.label"
          data-part="emoji"
          @click="pick(item, $event)"
        >
          <img v-if="item.url" :src="item.url" alt="" loading="lazy" class="size-6 object-contain" />
          <span v-else aria-hidden="true">{{ item.char }}</span>
        </button>
      </div>
    </LpScrollArea>
  </div>
</template>
