<script lang="ts">
// The consumer's `class` is merged into the root's own rather than appended to
// it, so opt out of the automatic pass-through that would add it a second
// time, unmerged.
export default { inheritAttrs: false }

export type SelectLabels = {
  clear: string
  selected: string
  placeholder: string
  search: string
  searchLabel: string
  empty: string
  loading: string
  /** The option that adds what was typed, with `creatable`. `{query}` is the text. */
  create: string
}

/** The select's parts, for its `ui` prop, `lpConfig({ ui: { select } })` and `[data-part]` CSS. */
export type SelectPart = "trigger" | "value" | "chip" | "panel" | "search" | "list" | "option" | "empty"
</script>

<script setup lang="ts" generic="V extends SelectValue = string">
import { toneColor } from "./tone"
import IconCloseButton from "./IconCloseButton.vue"
import { CONTROL_SIZE } from "./controlSize"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
/*
 * One select to rule them all — built on reka-ui Combobox.
 * `searchable` opts into the filter input; without it, it's a plain select.
 * `multiple` + `clearable` are orthogonal flags. Generic over the value type V
 * (string by default; pass number-valued options to get a numeric model) so
 * change/update events carry the caller's exact type — no casts at call-sites.
 */
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxPortal,
  ComboboxRoot,
  ComboboxTrigger,
  ComboboxLabel,
  ComboboxViewport,
  ComboboxVirtualizer,
} from "reka-ui"
import { computed, nextTick, reactive, ref, shallowRef, useAttrs, useId, watch } from "vue"
import { useAsyncTask } from "../composables/useAsyncTask"
import FieldWrapper from "./FieldWrapper.vue"
import { useFieldBlur, useOwnField, mergeDescribedBy } from "../composables/useField"
import { useLabels } from "../composables/useLpConfig"
import { useTextHistory } from "../composables/useTextHistory"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import PanelScrollbar from "./PanelScrollbar.vue"
import { COMBOBOX_FIT, holdEntrance, OPTION_ITEM, optionStagger, POPOVER_PANEL } from "./dropdown"
import LpIcon from "./LpIcon.vue"
import OptionContent from "./OptionContent.vue"
import LpRollingText from "./LpRollingText.vue"
import { optionMatches, type LpOptionBase, type OptionSelection } from "./options"
import { evictOldest, fitChips, toggledValues } from "./select"
import { nodeWindow, useOutsideGuard, usePortalTarget } from "../composables/useView"
import { useResizeObserver } from "../composables/useResizeObserver"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

export type SelectValue = string | number

export interface SelectOption<V extends SelectValue = SelectValue> extends LpOptionBase<V> {
  label: string
  /** A heading the option sits under; options with the same group are listed together, groups in first-seen order. */
  group?: string
}

/** What a picked value stands for when the options cannot say: same shape as LpAutocomplete's `selected`. */
export type SelectSelection = OptionSelection

type Model = V | V[] | undefined

const props = withDefaults(
  defineProps<{
    /** Contextual palette metadata; false excludes this control. */
    palette?: PaletteControlOptions
    modelValue?: Model
    options: SelectOption<V>[]
    placeholder?: string
    searchPlaceholder?: string
    searchable?: boolean
    multiple?: boolean
    clearable?: boolean
    disabled?: boolean
    invalid?: boolean
    /** A message under the select, as on LpInput: it marks the select invalid (what `form.field()` hands it). */
    error?: string
    emptyText?: string
    // Server-side search: bind with `v-model:searchTerm`. When provided, the
    // parent owns filtering (fetches matching `options` per term), so the
    // built-in client filter is bypassed. `loading` shows a busy hint.
    searchTerm?: string
    loading?: boolean
    loadingText?: string
    /** Trigger height, keyed to --size-control-*. Default "md". */
    size?: "sm" | "md" | "lg"
    /**
     * What the current value stands for, for when `options` cannot say: with
     * server-side search the picked option is usually not among the current
     * results, and a value restored from a saved form arrives before any list
     * does. For `multiple`, an array matching `modelValue` by position.
     * Options the user picks in this session are remembered on their own, so
     * this is only needed for values the field has never listed.
     */
    selected?: SelectSelection | (SelectSelection | null | undefined)[] | null
    labels?: Partial<SelectLabels>
    /**
     * Classes for the select's parts: trigger, value, chip, panel, search,
     * list, option, empty. `panel: 'w-80'` unpins the list from the field's
     * width; `list: 'max-h-96'` lets it grow taller.
     */
    ui?: UiOverrides<SelectPart>
    /**
     * Fetches the options for what is typed: `(query, signal) => Promise<options>`.
     * It runs when the list opens and again as the query changes (debounced),
     * the previous request aborted through `signal`; the list shows the
     * loading line meanwhile. `options` is then only a starting point. Picks
     * keep their names after they drop out of the results.
     */
    load?: (query: string, signal: AbortSignal) => Promise<SelectOption<V>[]> | SelectOption<V>[]
    /** Wait after the last key before `load` runs, ms. */
    loadDelay?: number
    /**
     * Render only the options in view, for lists of thousands (players, items,
     * versions). `true` always; a number turns it on above that many options
     * (the default, 300). Groups are flattened while virtual.
     */
    virtual?: boolean | number
    /**
     * With a search box, offer what was typed as a new option when nothing
     * matches it exactly: picking it emits `create` with the text. The app adds
     * the option (and sets the value, usually to the new one).
     */
    creatable?: boolean
    /**
     * The right-click menu on the field (also Shift+F10 / the menu key): Copy
     * label, Copy value, Select all and Select none (with `multiple`), Clear
     * (with `clearable`), Reset to default. False leaves the browser's own
     * menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the select's. */
    menuItems?: ContextMenuItemDef[]
    /** What the menu's "Reset to default" puts back. */
    defaultValue?: Model
  }>(),
  { palette: undefined,
    menu: true,
    defaultValue: undefined,
    searchable: false,
    multiple: false,
    clearable: false,
    disabled: false,
    searchTerm: undefined,
    loading: false,
    size: "md",
    loadDelay: 250,
    virtual: 300,
  },
)

/* The text steps with the height, as in every other kit field: a small select beside a small input read a size larger. */
const SIZE_HEIGHT = CONTROL_SIZE
const anchorHeight = computed(() => SIZE_HEIGHT[props.size])

const { field, wrapper, ownAttrs } = useOwnField(() => ({ error: props.error, invalid: props.invalid, disabled: props.disabled }))
const labels = useLabels<SelectLabels>(
  "select",
  {
    clear: "Clear",
    selected: "{count} selected",
    placeholder: "Select…",
    search: "Search…",
    searchLabel: "Search options",
    empty: "Nothing found",
    loading: "Searching…",
    create: "Create “{query}”",
  },
  () => props.labels,
)
// An explicit prop still wins; unset, the text comes from the app's labels so
// one config translates every select at once.
const placeholderText = computed(() => props.placeholder ?? labels.value.placeholder)
const searchPlaceholderText = computed(() => props.searchPlaceholder ?? labels.value.search)
const emptyLabel = computed(() => props.emptyText ?? labels.value.empty)
const loadingLabel = computed(() => props.loadingText ?? labels.value.loading)

// The consumer's `class="w-40"` has to beat the root's own layout.
const { class: rootClass, attrs: rootAttrs } = useMergedAttrs("relative", ownAttrs)

/* Whether a value is picked, for the #option slot. */
function isSelected(value: unknown): boolean {
  return modelList.value.some((v) => v === value)
}

const ui = useUi<SelectPart>(
  "select",
  () => ({
    trigger: "group flex w-full items-center gap-2 rounded-field border bg-surface-soft px-3 text-ink lp-state-size focus-within:ring-2",
    value: "flex min-w-0 items-center gap-2",
    chip: "inline-flex max-w-40 min-w-0 items-center gap-1 rounded-pill bg-surface-raised py-0.5 pr-2 text-xs font-medium text-ink",
    panel: `${POPOVER_PANEL} z-(--z-popover) w-(--reka-combobox-trigger-width) overflow-hidden ${COMBOBOX_FIT}`,
    search: "border-b border-line p-2",
    list: "max-h-56 min-h-0 flex-1 overflow-y-auto p-1",
    option: `${OPTION_ITEM} justify-between data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50`,
    empty: "px-3 py-4 text-center text-sm italic text-muted",
  }),
  () => props.ui,
)

const emit = defineEmits<{
  // Full v-model state (single value, array for multiple, or empty).
  (e: "update:modelValue", value: Model): void
  // The value the user just chose — always a concrete V, so single-select
  // handlers can take `(v: V)` without widening. With `multiple` it is the
  // value just toggled, on or off: `modelValue.includes(v)` tells which.
  (e: "change", value: V): void
  // Search input text (for `v-model:searchTerm` / server-side search).
  (e: "update:searchTerm", value: string): void
  /** Focus left the whole field (not into its own list or clear button). */
  (e: "blur", event: FocusEvent): void
  /** `creatable`: the typed text was picked as a new option. */
  (e: "create", query: string): void
}>()

// Server-side search is active when the parent binds searchTerm.
const boundTerm = computed(() => props.searchTerm !== undefined)
const serverSide = computed(() => boundTerm.value || !!props.load)
const localQuery = ref("")
const query = computed<string>({
  get: () => (boundTerm.value ? (props.searchTerm ?? "") : localQuery.value),
  set: (v) => {
    if (boundTerm.value) emit("update:searchTerm", v)
    else localQuery.value = v
  },
})
const searchEl = ref<HTMLInputElement | null>(null)
// Ctrl+Z that always works, a cleared or reformatted value included (see useTextHistory).
useTextHistory(searchEl, { value: () => query.value })

/* `load`: the options come from the app per query; the last answer wins, earlier requests are aborted. */
const loaded = shallowRef<SelectOption<V>[] | null>(null)
const loader = useAsyncTask<SelectOption<V>[]>()
function fetchOptions(delay: number) {
  const load = props.load
  if (!load) return
  const q = query.value
  loader.run((signal) => load(q, signal), { delay, apply: (list) => (loaded.value = list), fail: () => (loaded.value = []) })
}
const allOptions = computed<SelectOption<V>[]>(() => loaded.value ?? props.options)
const busy = computed(() => props.loading || loader.pending.value)

// The search box keeps whatever was typed last time, so reopening the list
// showed it still filtered — usually down to the single option matching the
// current value, which reads as "the list only has what I already picked".
// Clearing on both edges of the transition means every opening starts whole.
//
// This is not enough on its own: reka seeds the box on *select*, not on open,
// so the next opening filters before this runs. `reset-search-term-on-select`
// below is what stops the seeding; this keeps a stale term from surviving.
/** Whether the list is open: `v-model:open` opens it from elsewhere (a shortcut, a command) or follows it. */
const isOpen = defineModel<boolean>("open", { default: false })
function onOpenChange(open: boolean) {
  isOpen.value = open
}
watch(isOpen, (open) => {
  query.value = ""
  // Opened from elsewhere (a command, a shortcut): the field takes focus first, as a press on it
  // would give it, or a focus trap around the field (a dialog) pulls focus back and shuts the list.
  const trigger = triggerRef.value?.$el as HTMLElement | undefined
  if (open && trigger && !trigger.contains(trigger.ownerDocument.activeElement)) trigger.focus({ preventScroll: true })
  if (open) fetchOptions(0)
  else loader.cancel()
})
watch(localQuery, () => {
  if (props.load && isOpen.value) fetchOptions(props.loadDelay)
})
async function openFromKeyboard(event: KeyboardEvent) {
  if (field.value.disabled || isOpen.value || !["ArrowDown", "ArrowUp"].includes(event.key)) return
  event.preventDefault()
  event.stopPropagation()
  const trigger = event.currentTarget as HTMLElement
  trigger.click()
  await nextTick()
  const panel = trigger.ownerDocument.getElementById(trigger.getAttribute("aria-controls") ?? "")
  const search = panel?.querySelector<HTMLInputElement>('input:not([disabled])')
  const items = panel?.querySelectorAll<HTMLElement>('[role="option"]:not([data-disabled])')
  const selected = panel?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]:not([data-disabled])')
  const target = search ?? selected ?? (event.key === "ArrowUp" ? items?.[items.length - 1] : items?.[0])
  // Something else may have kept the list shut: nothing to move into then.
  if (isOpen.value) target?.focus()
}

/*
 * reka reads the arrow keys from the search box. A list without one takes focus
 * on an option, where its own handling put focus straight back on the option
 * the list opened on, so that was all a keyboard could ever pick. Taken here,
 * ahead of it.
 */
const LIST_KEYS = ["ArrowDown", "ArrowUp", "Home", "End", "PageDown", "PageUp", "Enter"]

const PAGE = 10
function moveInList(event: KeyboardEvent) {
  // Tab leaves the field from the trigger: from a portalled option the browser went on to the end of the page.
  if (event.key === "Tab" && isOpen.value) {
    isOpen.value = false
    triggerRef.value?.$el.focus({ preventScroll: true })
    return
  }
  // A page at a time in a long list. With a search box reka keeps the highlight, so it is walked by its own arrows.
  if ((event.key === "PageDown" || event.key === "PageUp") && (props.searchable || serverSide.value)) {
    event.preventDefault()
    event.stopPropagation()
    const key = event.key === "PageDown" ? "ArrowDown" : "ArrowUp"
    const target = event.target as HTMLElement
    const Key = nodeWindow(target).KeyboardEvent
    for (let i = 0; i < PAGE; i++) target.dispatchEvent(new Key("keydown", { key, bubbles: true, cancelable: true }))
    return
  }
  if (props.searchable || serverSide.value || !LIST_KEYS.includes(event.key)) return
  const list = event.currentTarget as HTMLElement
  const items = Array.from(list.querySelectorAll<HTMLElement>('[role="option"]:not([data-disabled])'))
  if (!items.length) return
  event.preventDefault()
  event.stopPropagation()
  const at = items.indexOf(list.ownerDocument.activeElement as HTMLElement)
  if (event.key === "Enter") {
    items[at]?.click()
    return
  }
  const last = items.length - 1
  const next = {
    ArrowDown: at === last ? 0 : at + 1,
    ArrowUp: at <= 0 ? last : at - 1,
    Home: 0,
    End: last,
    PageDown: Math.min(last, at + PAGE),
    PageUp: Math.max(0, at - PAGE),
  }[event.key]
  items[next ?? 0]?.focus()
}

// Leaving the field, not moving between its parts: the trigger and the list
// are marked with one id, because the list is portalled away from the trigger
// and a check on the trigger alone either missed the search box or took a
// step into it for leaving.
const { partId, onFocusOut } = useFieldBlur((event) => emit("blur", event))
const triggerRef = ref<{ $el: HTMLElement } | null>(null)

/*
 * A pick closes the list while the chosen option still holds focus, then the
 * option is removed and focus falls to the body: the field looked left, and
 * the next arrow key went to the page (inside the palette's editor it went
 * nowhere). Focus dropped by a closed list goes back to the trigger instead,
 * and that is not leaving the field, so no blur is reported for it.
 *
 * Only Chromium sends focusout for an element removed while it holds focus.
 * Firefox and Safari drop focus to the body in silence, so the list's going
 * away is checked too.
 */
let listHeldFocus = false
function onListLeaving(node: { el: unknown }) {
  const el = node.el as Node | null
  listHeldFocus = !!el?.ownerDocument && isInList(el.ownerDocument.activeElement)
}
function onListGone() {
  const trigger = triggerRef.value?.$el
  if (!listHeldFocus || isOpen.value || !trigger?.isConnected) return
  const { activeElement, body } = trigger.ownerDocument
  if (!activeElement || activeElement === body) trigger.focus({ preventScroll: true })
}
const isInList = (el: Element | null) => !!el?.closest(`[data-lp-field-part="${CSS.escape(partId)}"][data-part="panel"]`)

function onListFocusOut(event: FocusEvent) {
  const trigger = triggerRef.value?.$el
  if (isOpen.value || event.relatedTarget || !trigger?.isConnected) {
    onFocusOut(event)
    return
  }
  trigger.focus({ preventScroll: true })
}

/*
 * The trigger's name. reka hard-codes aria-label="Show popup" on it, which hid
 * the field's label and the chosen value; aria-labelledby outranks aria-label,
 * so inside a labelled field the name is the label plus the value. On its own,
 * the consumer's aria-label plus the value, else the value or placeholder: the
 * name has to hold the text the button shows, or a voice user who says what
 * they see ("click Alpha") cannot reach it (WCAG 2.5.3).
 */
const attrs = useAttrs()
const valueId = `lp-select-${useId()}-value`
const valueText = computed(() => (chips.value.length ? chipNames.value : displayLabel.value || placeholderText.value))
const triggerName = computed(() =>
  field.value.labelId
    ? { "aria-labelledby": `${field.value.labelId} ${valueId}`, "aria-label": undefined }
    : { "aria-label": [attrs["aria-label"] as string | undefined, valueText.value].filter(Boolean).join(", ") },
)

// reka's Combobox forbids an empty-string item value (it reserves "" for
// "cleared"). An empty-string option is legitimate for us (e.g. "Any edition"),
// so we encode "" to a sentinel for reka and decode it back at the boundary —
// callers never see the sentinel.
const EMPTY_SENTINEL = "\u0000__lp_empty__"
function encode(v: SelectValue): SelectValue
function encode(v: SelectValue | undefined): SelectValue | undefined
function encode(v: SelectValue | undefined): SelectValue | undefined {
  return v === "" ? EMPTY_SENTINEL : v
}
function decode(v: SelectValue): SelectValue {
  return v === EMPTY_SENTINEL ? ("" as SelectValue) : v
}

// Whether "" is a real choice here, or just how the caller spells "nothing
// picked yet". Only the first deserves the sentinel: encoding the second hands
// reka a value with no matching item, and it seeds the search box with that —
// filtering the list down to nothing on a field the user has not touched.
const hasEmptyOption = computed(() =>
  allOptions.value.some((o) => (o.value as SelectValue) === ""),
)

const comboModel = computed<SelectValue | SelectValue[] | undefined>(() => {
  const v = props.modelValue
  if (Array.isArray(v)) return v.map((item) => encode(item) as SelectValue)
  if (v === "" && !hasEmptyOption.value) return undefined
  return encode(v as SelectValue | undefined)
})

const filtered = computed(() => {
  // Server-side mode: the parent already returns the matching options.
  if (serverSide.value) return allOptions.value
  const q = query.value.trim()
  if (!props.searchable || !q) return allOptions.value
  return allOptions.value.filter((o) => optionMatches(o, q))
})

/* Options under their headings, groups in the order they first appear; one untitled group when none is named. */
const grouped = computed(() => {
  const order: (string | undefined)[] = []
  const byGroup = new Map<string | undefined, { option: SelectOption<V>; index: number }[]>()
  filtered.value.forEach((option, index) => {
    if (!byGroup.has(option.group)) {
      byGroup.set(option.group, [])
      order.push(option.group)
    }
    byGroup.get(option.group)!.push({ option, index })
  })
  return order.map((group) => ({ group, items: byGroup.get(group)! }))
})
/* `creatable`: what was typed, when no option is called exactly that. */
const createText = computed(() => {
  const q = query.value.trim()
  if (!props.creatable || !q) return ""
  return allOptions.value.some((o) => o.label.toLowerCase() === q.toLowerCase()) ? "" : q
})
const CREATE_VALUE = "\u0000__lp_create__"
function onCreate() {
  const text = createText.value
  if (!text) return
  emit("create", text)
  query.value = ""
  // One value: the pick is made, so the list closes back to the trigger as any pick does.
  if (!props.multiple) {
    isOpen.value = false
    triggerRef.value?.$el.focus({ preventScroll: true })
  }
}

// The virtual list places rows by these heights and never measures them: an option with a muted
// second line (description) is one line taller, or its rows overlap the next.
const rowSize = (i: number) => (filtered.value[i]?.description ? 52 : 36)
const isVirtual = computed(() => (typeof props.virtual === "number" ? filtered.value.length > props.virtual : props.virtual))

/*
 * What a value stands for. `options` alone could not say once they changed:
 * with server-side search the pick drops out of the results on the next query,
 * and the trigger fell back to the placeholder (or printed a raw id with
 * `multiple`). So, in order: what the parent says through `selected`, the
 * option currently listed, and the option the user picked earlier in this
 * session, remembered here for exactly that case.
 */
type Shown = { label: string; hint?: string; image?: string; icon?: string; color?: string }

const remembered = reactive(new Map<SelectValue, Shown>())
const REMEMBERED_LIMIT = 500

function fromOption(o: SelectOption<V>): Shown {
  return { label: o.label, hint: o.description, image: o.image, icon: o.icon, color: o.color }
}

function remember(values: readonly SelectValue[]) {
  for (const v of values) {
    const o = allOptions.value.find((x) => x.value === v)
    if (o) remembered.set(v, fromOption(o))
  }
  evictOldest(remembered, new Set(values), REMEMBERED_LIMIT)
}

const modelList = computed<V[]>(() => {
  const v = props.modelValue
  if (Array.isArray(v)) return v
  return v === undefined || (v === "" && !hasEmptyOption.value) ? [] : [v]
})

watch([modelList, allOptions], ([values]) => remember(values), { immediate: true })

function shown(v: V, index: number): Shown | undefined {
  const sel = props.selected
  const given = Array.isArray(sel) ? sel[index] : index === 0 ? sel : undefined
  if (given?.label) return given
  const o = allOptions.value.find((x) => x.value === v)
  return o ? fromOption(o) : remembered.get(v)
}

const current = computed(() => {
  if (props.multiple) return undefined
  const v = modelList.value[0]
  return v === undefined ? undefined : shown(v, 0)
})

// Chips for the picks that have a name; the rest are only counted.
const chips = computed(() =>
  props.multiple
    ? modelList.value.flatMap((value, i) => {
        const s = shown(value, i)
        return s ? [{ value, ...s }] : []
      })
    : [],
)

const displayLabel = computed(() => {
  if (props.multiple) {
    const count = modelList.value.length
    return count ? labels.value.selected.replace("{count}", String(count)) : ""
  }
  return current.value?.label ?? ""
})

// What makes the shown pick "another one": its name, hint and picture together.
const rollKey = computed(() => {
  const c = current.value
  return c ? [c.label, c.hint ?? "", c.image ?? c.icon ?? ""].join("\u0000") : `\u0000${placeholderText.value}`
})

/*
 * Chips collapse to "+N" when the row runs out of room. Every chip is drawn a
 * second time in an invisible probe row at its natural width; the visible row
 * keeps as many as fit beside the "+N" chip. The probe's "+N" is sized for the
 * whole count, the widest it can get, so the fit never overshoots.
 */
const chipRow = ref<HTMLElement | null>(null)
const probeRow = ref<HTMLElement | null>(null)
const fit = ref(Number.POSITIVE_INFINITY)

function measure() {
  const row = chipRow.value
  const probe = probeRow.value
  if (!row || !probe) return
  const kids = Array.from(probe.children) as HTMLElement[]
  const more = kids.pop()
  const gap = Number.parseFloat(nodeWindow(probe).getComputedStyle(probe).columnGap) || 0
  fit.value = fitChips(
    kids.map((k) => k.offsetWidth),
    row.clientWidth,
    gap,
    more?.offsetWidth ?? 0,
  )
}

useResizeObserver(chipRow, () => measure())
// The chips can change width while the row keeps its own: a web font arriving,
// a theme. The probe is as wide as they are, so it notices.
useResizeObserver(probeRow, () => measure())
watch(chips, () => void nextTick(measure), { flush: "post", deep: true })

const shownChips = computed(() => chips.value.slice(0, fit.value))
const hiddenCount = computed(() => modelList.value.length - shownChips.value.length)
// The chips are drawn for the eye; a screen reader gets the names as a sentence.
const chipNames = computed(() => {
  const names = chips.value.map((c) => c.label)
  const unnamed = modelList.value.length - names.length
  if (unnamed) names.push(labels.value.selected.replace("{count}", String(unnamed)))
  return names.join(", ")
})

const hasValue = computed(() => modelList.value.length > 0)

function onUpdate(value: unknown) {
  const decoded = Array.isArray(value)
    ? value.map((item) => decode(item as SelectValue))
    : decode(value as SelectValue)
  remember(Array.isArray(decoded) ? decoded : [decoded])
  const previous = modelList.value
  emit("update:modelValue", decoded as Model)
  if (!Array.isArray(decoded)) {
    emit("change", decoded as V)
    return
  }
  for (const v of toggledValues<SelectValue>(previous, decoded)) emit("change", v as V)
}

function clear() {
  if (field.value.disabled) return
  emit("update:modelValue", (props.multiple ? [] : undefined) as Model)
}

const sameModel = (a: Model, b: Model) =>
  Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v) => b.includes(v)) : a === b
function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  const l = m.labels.value
  const picked = modelList.value
  const reset = props.defaultValue
  const out: ContextMenuItemDef[] = [
    m.copyItem(props.multiple ? chipNames.value : (current.value?.label ?? ""), l.copyName),
    m.copyItem(picked.map(String).join(", "), l.copyValue),
  ]
  if (props.multiple) {
    // Every option that can be picked, the disabled ones already picked kept.
    const all = allOptions.value.filter((o) => !o.disabled || picked.includes(o.value)).map((o) => o.value)
    out.push(
      { ...m.selectAllItem(() => onUpdate(all), all.every((v) => picked.includes(v))), shortcut: undefined, separatorBefore: true },
      { label: l.selectNone, icon: "lucide:circle-slash", disabled: !picked.length, onSelect: clear },
    )
  } else if (props.clearable) out.push({ ...m.clearItem(clear, !picked.length), separatorBefore: true })
  if (reset !== undefined) out.push(m.resetItem(() => onUpdate(reset), sameModel(props.modelValue, reset)))
  return out
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu && !field.value.disabled) ? target : null
  },
  (m) => joinMenus(menuFor(m), props.menuItems),
)

// Overlays open in the window this component renders in (an LpFrame's, inside one).
const portalTo = usePortalTarget()
// What happens in another document (the page around a frame, or a frame in
// the page) is not "outside" for this layer.
const guardOutside = useOutsideGuard()

usePaletteControl({ disabled: () => field.value.disabled, invalid: () => field.value.invalid, editorProps: () => ({ selected: props.multiple ? modelList.value.map((value, index) => shown(value, index)) : current.value }) })
// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// reset-search-term-on-{select,blur}: reka writes the chosen value into the
// search box, and with no displayValue that is the raw value — an id, not a
// label. Here the trigger shows the selection and the box only filters, so
// the seeding left the list pinned to one option until it was cleared by
// hand. Both flags default true and reach the same writer, so both must go:
// we own the term (`query`) and reka must not write to it.
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <ComboboxRoot
    :model-value="comboModel"
    :multiple="multiple"
    :disabled="field.disabled"
    :required="field.required"
    :ignore-filter="true"
    :reset-search-term-on-select="false"
    :reset-search-term-on-blur="false"
    :class="rootClass"
    v-bind="rootAttrs"
    :open="isOpen"
    @update:model-value="onUpdate"
    @update:open="onOpenChange"
  >
    <ComboboxAnchor
      :data-lp-field-part="partId"
      data-lp-ring-owner
      @focusout="onFocusOut"
      @contextmenu="menuHost.onContextMenu"
      data-part="trigger"
      :class="[
        anchorHeight,
        ui.trigger,
        field.disabled && 'cursor-not-allowed opacity-55',
        field.invalid
          ? 'border-danger focus-within:border-danger focus-within:ring-danger-soft'
          : 'border-line focus-within:border-brand focus-within:ring-ring',
      ]"
    >
      <!-- min-w-0 so the `truncate` below can actually take effect: a flex item
           will not go narrower than its content without it, so a long
           placeholder stretched the whole field past the viewport instead of
           being cut short. -->
      <span :id="valueId" hidden>{{ valueText }}</span>
      <ComboboxTrigger
        ref="triggerRef"
        :id="field.id"
        :tabindex="field.disabled ? -1 : 0"
        @keydown="openFromKeyboard"
        v-bind="triggerName"
        :aria-invalid="field.invalid || undefined"
        :aria-describedby="mergeDescribedBy(rootAttrs['aria-describedby'], field.describedBy)"
        class="flex min-w-0 flex-1 items-center gap-2 outline-none"
      >
        <!-- Several picks read as chips (picture + name) that collapse into
             "+N" when the row runs out of room. Only when no pick has a name
             does the field fall back to "N selected". -->
        <span
          v-if="chips.length"
          ref="chipRow"
          class="relative flex min-w-0 flex-1 items-center gap-1 overflow-hidden"
        >
          <span class="sr-only">{{ chipNames }}</span>
          <TransitionGroup
            enter-active-class="animate-[chip-in_var(--duration-fast)_var(--ease-emphasized)] motion-reduce:animate-none"
            leave-active-class="animate-[chip-out_var(--duration-fast)_ease] motion-reduce:animate-none"
          >
            <span
              v-for="(chip, i) in shownChips"
              :key="String(chip.value)"
              aria-hidden="true"
              data-part="chip"
              :class="[ui.chip, chip.image || chip.icon ? 'pl-0.5' : 'pl-2', i === shownChips.length - 1 ? '' : 'shrink-0']"
            >
              <slot name="chip" :option="chip">
              <span v-if="chip.color" class="ml-1.5 size-2 shrink-0 rounded-full" :style="{ background: toneColor(chip.color) }" aria-hidden="true" />
              <img v-if="chip.image" :src="chip.image" alt="" class="size-4 shrink-0 rounded-full object-cover" />
              <LpIcon v-else-if="chip.icon" :name="chip.icon" :size="12" class="ml-1 shrink-0 text-muted" />
              <span class="truncate">{{ chip.label }}</span>
              </slot>
            </span>
            <span
              v-if="hiddenCount"
              key="lp-select-more"
              aria-hidden="true"
              class="inline-flex shrink-0 items-center rounded-pill bg-surface-raised px-2 py-0.5 text-xs font-medium text-muted"
            >
              <LpRollingText :value="`+${hiddenCount}`" />
            </span>
          </TransitionGroup>
          <!-- Probe: every chip at its natural width, for the fit above. -->
          <span
            ref="probeRow"
            aria-hidden="true"
            class="pointer-events-none invisible absolute top-0 left-0 flex w-max gap-1"
          >
            <span
              v-for="chip in chips"
              :key="String(chip.value)"
              class="inline-flex max-w-40 items-center gap-1 rounded-pill py-0.5 pr-2 text-xs font-medium"
              :class="chip.image || chip.icon ? 'pl-0.5' : 'pl-2'"
            >
              <span v-if="chip.image" class="size-4 shrink-0" />
              <span v-else-if="chip.icon" class="ml-1 size-3 shrink-0" />
              <span class="truncate">{{ chip.label }}</span>
            </span>
            <span class="inline-flex px-2 py-0.5 text-xs font-medium">+{{ modelList.length }}</span>
          </span>
        </span>
        <template v-else>
          <!-- The pick turns over as one piece: its picture, name and hint
               leave together and the next ones arrive together. Animated
               apart (a fading picture, a rolling name, a cross-faded hint)
               they ran at three speeds, and for a moment the old hint stood
               beside the new one and shoved the row. -->
          <LpRollingText :value="rollKey" align="start" class="min-w-0 flex-1">
            <span :class="ui.value" data-part="value">
              <!-- #selected draws the pick; `option` is undefined while nothing is picked. -->
              <slot name="selected" :option="current" :placeholder="placeholderText">
              <span v-if="current?.color" class="block size-2.5 shrink-0 rounded-full" :style="{ background: toneColor(current.color) }" aria-hidden="true" />
              <img
                v-if="current?.image"
                :src="current.image"
                alt=""
                class="block size-5 shrink-0 rounded-full object-cover"
              />
              <LpIcon v-else-if="current?.icon" :name="current.icon" :size="16" class="block shrink-0 text-muted" />
              <span class="min-w-0 truncate" :class="displayLabel ? '' : 'text-muted'">{{ displayLabel || placeholderText }}</span>
              <span v-if="current?.hint" class="min-w-0 truncate text-muted">{{ current.hint }}</span>
              </slot>
            </span>
          </LpRollingText>
        </template>
      </ComboboxTrigger>
      <IconCloseButton
        v-if="clearable && hasValue && !field.disabled"
        inline
        :label="labels.clear"
        @pointerdown.prevent
        @click="clear"
      />
      <!-- A second way in for the pointer only: the main trigger already owns
           focus and the accessible name, so this one stays out of the tab order
           and the accessibility tree. -->
      <ComboboxTrigger
        tabindex="-1"
        aria-hidden="true"
        class="group/trig flex shrink-0 items-center text-muted transition-[rotate,color] duration-200 ease-[var(--ease-emphasized)] group-hover:text-ink data-[state=open]:rotate-180"
      >
        <!-- hover nudge lives on the icon itself so it doesn't fight the
             trigger's open-state rotate (both would write `transform`). Only
             nudge while CLOSED — once open the trigger is rotated 180°, so the
             downward hover shift would invert and jitter against the rotation. -->
        <LpIcon
          name="lucide:chevron-down"
          :size="16"
          class="transition-transform duration-200 ease-[var(--ease-emphasized)] group-data-[state=closed]/trig:group-hover:translate-y-1"
        />
      </ComboboxTrigger>
    </ComboboxAnchor>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />

    <ComboboxPortal :to="portalTo">
      <ComboboxContent
        :ref="(c) => holdEntrance((c as { $el?: Node } | null)?.$el)"
        :data-lp-field-part="partId"
        @focusout="onListFocusOut"
        @keydown.capture="moveInList"
        @interact-outside="guardOutside"
        @escape-key-down="guardOutside"
        position="popper"
        :side-offset="6"
        :class="ui.panel"
        data-part="panel"
      >
        <div v-if="searchable || serverSide" :class="ui.search" data-part="search">
          <ComboboxInput
            :ref="(c) => (searchEl = (c as { $el?: HTMLInputElement } | null)?.$el ?? null)"
            v-model="query"
            :placeholder="searchPlaceholderText"
            :aria-label="labels.searchLabel"
            class="lp-entry h-(--size-control-sm) w-full rounded-inner border border-line bg-surface-soft px-2.5 text-sm text-ink outline-none placeholder:text-muted focus:border-brand"
          />
        </div>

        <ComboboxViewport :class="ui.list" data-part="list" @vue:before-unmount="onListLeaving" @vue:unmounted="onListGone">
          <PanelScrollbar />
          <div v-if="busy && !filtered.length" :class="ui.empty" data-part="empty">
            {{ loadingLabel }}
          </div>
          <ComboboxItem
            v-if="createText"
            :value="CREATE_VALUE"
            :class="ui.option"
            data-part="create"
            @select.prevent="onCreate"
          >
            <span class="flex min-w-0 items-center gap-2"><LpIcon name="lucide:plus" :size="14" class="shrink-0 text-brand" /><span class="truncate">{{ labels.create.replace("{query}", createText) }}</span></span>
          </ComboboxItem>
          <ComboboxEmpty v-else-if="!busy" :class="ui.empty" data-part="empty">
            <slot name="empty" :query="query">{{ emptyLabel }}</slot>
          </ComboboxEmpty>

          <!-- Thousands of options: only the ones in view are rendered. -->
          <ComboboxVirtualizer
            v-if="isVirtual"
            v-slot="{ option: opt }"
            :options="filtered"
            :estimate-size="rowSize"
            :text-content="(o: SelectOption<V>) => o.label"
          >
            <ComboboxItem :value="encode(opt.value)" :disabled="opt.disabled" :class="[ui.option, 'w-full !animate-none']" data-part="option">
              <slot name="option" :option="opt" :selected="isSelected(opt.value)">
                <OptionContent :option="opt" />
              </slot>
              <ComboboxItemIndicator class="flex shrink-0 items-center text-brand">
                <LpIcon name="lucide:check" :size="16" />
              </ComboboxItemIndicator>
            </ComboboxItem>
          </ComboboxVirtualizer>

          <template v-else>
            <ComboboxGroup v-for="g in grouped" :key="g.group ?? '\u0000'" data-part="group">
              <ComboboxLabel v-if="g.group" class="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted" data-part="group-label">
                {{ g.group }}
              </ComboboxLabel>
              <ComboboxItem
                v-for="{ option: opt, index: i } in g.items"
                :key="String(opt.value)"
                :value="encode(opt.value)"
                :disabled="opt.disabled"
                :style="optionStagger(i)"
                :class="ui.option"
                data-part="option"
              >
                <slot name="option" :option="opt" :selected="isSelected(opt.value)">
                  <OptionContent :option="opt" />
                </slot>
                <ComboboxItemIndicator class="flex shrink-0 items-center text-brand">
                  <LpIcon name="lucide:check" :size="16" />
                </ComboboxItemIndicator>
              </ComboboxItem>
            </ComboboxGroup>
          </template>
        </ComboboxViewport>
      </ComboboxContent>
    </ComboboxPortal>
  </ComboboxRoot>
  </FieldWrapper>
</template>
