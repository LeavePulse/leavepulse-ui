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

/** The emoji picker's parts, for its `ui` prop, `lpConfig({ ui: { emojiPicker } })` and `[data-part]` CSS. */
export type EmojiPickerPart = "root" | "search" | "sets" | "scroller" | "message" | "grid" | "emoji" | "glyph" | "tip"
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
 * - The emoji under the pointer (or the keyboard) pops to full size on its
 *   own, the neighbours staying as they are, and a tip above it names it
 *   (when it has a name beyond its character).
 * - `pick` also hands over the emoji's button (`from`), so a caller can fly
 *   a copy from where it was picked (LpReactions does).
 */
import { computed, nextTick, ref, watch } from "vue"
import { isHTMLElement } from "../composables/realm"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { arrowFocus } from "../composables/spatialNav"
import { PANEL_SURFACE } from "./dropdown"
import LpInput from "./LpInput.vue"
import LpScrollArea from "./LpScrollArea.vue"
import LpSegmented from "./LpSegmented.vue"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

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
    /**
     * Classes for the parts: root, search (the search field), sets (the set
     * switcher's row), scroller (the scrolling area), message (loading, empty
     * or no results), grid, emoji (one emoji's button), glyph (the emoji
     * inside it), tip (the name shown over the pointed one).
     */
    ui?: UiOverrides<EmojiPickerPart>
    /**
     * The right-click menu on an emoji (also Shift+F10 / the menu key): Copy
     * emoji, Add to / Remove from favourites (with `favourites`), Clear recent
     * (with `recentSet`). False leaves the browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the picker's. */
    menuItems?: ContextMenuItemDef[]
    /** The ids the app keeps as favourites: the menu offers to add or remove one (the `favourite` event). */
    favourites?: string[]
    /** The id of the set that holds recent picks: the menu offers to clear it (the `clearRecent` event). */
    recentSet?: string
  }>(),
  { pressed: () => [], searchable: true, columns: 8, limit: 300, menu: true },
)
const emit = defineEmits<{
  /** An emoji was picked: `keep` with Shift (stay open for more), `from` its button in the grid. */
  (e: "pick", item: EmojiItem, how: { keep: boolean; from?: HTMLElement }): void
  /** The menu's Add to / Remove from favourites: the app keeps the list (`favourites`). */
  (e: "favourite", item: EmojiItem, on: boolean): void
  /** The menu's Clear recent: the app empties its `recentSet`. */
  (e: "clearRecent"): void
}>()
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
  const from = grid.value?.querySelector<HTMLElement>(`[data-id="${CSS.escape(item.id)}"]`) ?? undefined
  emit("pick", item, { keep: event.shiftKey, from })
}

/*
 * The name tip: one for the whole grid, over the emoji the pointer is on (or
 * the keyboard, when the pointer is not). Above the emoji, or below it when
 * there is no room above inside the picker.
 */
const rootEl = ref<HTMLElement | null>(null)
const tip = ref<{ id: string; label: string; x: number; y: number; below: boolean } | null>(null)
const named = (item: EmojiItem) => item.label && item.label !== item.char
function showTip(target: EventTarget | null) {
  const button = isHTMLElement(target) ? target.closest<HTMLElement>("[data-part='emoji']") : null
  const item = button ? shown.value?.find((i) => i.id === button.dataset.id) : undefined
  const root = rootEl.value
  if (!button || !item || !named(item) || !root) return void (tip.value = null)
  const a = button.getBoundingClientRect()
  const b = root.getBoundingClientRect()
  const below = a.top - b.top < 28
  tip.value = { id: item.id, label: item.label, x: a.left - b.left + a.width / 2, y: below ? a.bottom - b.top + 4 : a.top - b.top - 4, below }
}
function hideTip(event: FocusEvent | PointerEvent) {
  const next = (event as FocusEvent).relatedTarget
  if (isHTMLElement(next) && grid.value?.contains(next)) return
  tip.value = null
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

// The emoji a right-click (or Shift+F10 on a focused one) landed on.
function emojiAt(target: Element | null): EmojiItem | undefined {
  const id = target?.closest<HTMLElement>("[data-part='emoji']")?.dataset.id
  return id ? shown.value?.find((i) => i.id === id) : undefined
}
  // Off the emoji, with no recent set or items of the app's, there is nothing to offer.
function menuFor(m: UseMenuItems, target: Element): ContextMenuItemDef[] {
  const l = m.labels.value
  const item = emojiAt(target)
  const recent = props.recentSet ? props.sets.find((s) => s.id === props.recentSet) : undefined
  const out: ContextMenuItemDef[] = []
  if (item) {
    out.push(m.copyItem(item.char ?? item.label))
    if (props.favourites) {
      const on = props.favourites.includes(item.id)
      out.push({ label: on ? l.removeFavourite : l.addFavourite, icon: "lucide:star", onSelect: () => emit("favourite", item, !on) })
    }
  }
  if (recent) out.push({ label: l.clearRecent, icon: "lucide:eraser", separatorBefore: out.length > 0, disabled: !recent.items?.length, onSelect: () => emit("clearRecent") })
  return out
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu && (!!emojiAt(target) || !!props.recentSet || !!props.menuItems?.length)) ? target : null
  },
  (m, target) => ({ title: emojiAt(target)?.label, items: joinMenus(menuFor(m, target), props.menuItems) }),
)

// A new set or a search starts at the top.
const scroller = ref<InstanceType<typeof LpScrollArea> | null>(null)
watch([set, query], () => void nextTick(() => (scroller.value?.viewportEl as HTMLElement | null | undefined)?.scrollTo({ top: 0 })))

defineExpose({ focus: () => ((searchField.value?.$el as HTMLElement | undefined)?.querySelector("input") ?? firstButton())?.focus() })
const ui = useUi<EmojiPickerPart>(
  "emojiPicker",
  () => ({
    root: "relative flex w-max max-w-full flex-col gap-2",
    search: "",
    sets: "-mx-0.5 overflow-x-auto px-0.5",
    scroller: "max-h-64",
    message: "m-0 px-1 py-6 text-center text-sm text-muted",
    grid: "grid gap-0.5",
    emoji:
      "group/emoji grid size-9 place-items-center rounded-control text-xl outline-none lp-press hover:bg-ink/[0.06] active:scale-95 focus-visible:bg-ink/[0.08] focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-35 animate-[rise-in_var(--duration-medium)_var(--ease-emphasized)_both] [--rise:6px] motion-reduce:animate-none",
    glyph:
      "grid scale-[0.8] place-items-center transition-[scale] duration-[var(--duration-fast)] ease-[var(--ease-spring)] group-hover/emoji:scale-100 group-focus-visible/emoji:scale-100 group-disabled/emoji:scale-[0.8] motion-reduce:transition-none",
    tip: "pointer-events-none absolute z-10 whitespace-nowrap px-2 py-1 text-xs text-ink transition-[left,top] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="rootEl" data-part="root" v-bind="rest" :class="rootClass" data-lp-emoji-picker @contextmenu="menuHost.onContextMenu">
    <LpInput
      v-if="searchable"
      ref="searchField"
      v-model="query"
      size="sm"
      icon="lucide:search"
      clearable
      :placeholder="labels.search"
      :aria-label="labels.search"
      :class="ui.search"
      data-part="search"
      @keydown="onSearchKeydown"
    />
    <div v-if="sets.length > 1 && !query.trim()" :class="ui.sets" data-part="sets">
      <LpSegmented v-model="set" size="sm" :options="sets.map((s) => ({ value: s.id, label: s.label }))" />
    </div>
    <LpScrollArea ref="scroller" :class="ui.scroller" data-part="scroller" fade>
      <p v-if="message" :class="ui.message" data-part="message" role="status">{{ message }}</p>
      <div
        v-else
        ref="grid"
        role="group"
        :aria-label="labels.picker"
        :class="ui.grid"
        :style="{ gridTemplateColumns: `repeat(${columns}, 2.25rem)` }"
        data-part="grid"
        @keydown="onGridKeydown"
        @pointerover="showTip($event.target)"
        @pointerleave="hideTip"
        @focusin="showTip($event.target)"
        @focusout="hideTip"
      >
        <button
          v-for="(item, i) in shown"
          :key="item.id"
          type="button"
          :class="[ui.emoji, pressed.includes(item.id) ? 'bg-brand-soft' : '']"
          :style="{ animationDelay: `${Math.min(i, 24) * 12}ms` }"
          :disabled="item.disabled"
          :aria-label="item.label"
          :aria-pressed="pressed.length ? (pressed.includes(item.id) ? 'true' : 'false') : undefined"
          :data-id="item.id"
          data-part="emoji"
          @click="pick(item, $event)"
        >
          <!-- At rest a little under full size; the one pointed at (or focused) pops to full, alone. -->
          <span
            :class="ui.glyph"
            data-part="glyph"
            aria-hidden="true"
          >
            <img v-if="item.url" :src="item.url" alt="" loading="lazy" class="size-6 object-contain" />
            <template v-else>{{ item.char }}</template>
          </span>
        </button>
      </div>
    </LpScrollArea>
    <Transition
      enter-active-class="transition-[opacity,left,top] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      enter-from-class="opacity-0"
      leave-active-class="transition-opacity duration-[var(--duration-fast)] motion-reduce:transition-none"
      leave-to-class="opacity-0"
    >
      <span
        v-if="tip"
        :class="[ui.tip, PANEL_SURFACE]"
        :style="{ left: `${tip.x}px`, top: `${tip.y}px`, transform: `translate(-50%, ${tip.below ? '0' : '-100%'})` }"
        aria-hidden="true"
        data-part="tip"
      >{{ tip.label }}</span>
    </Transition>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </div>
</template>
