<script lang="ts">
export default { inheritAttrs: false }

export type TagsInputLabels = {
  remove: string
  duplicate: string
  max: string
  added: string
  removed: string
  loading: string
  suggestions: string
}

/** The tags field's parts, for its `ui` prop, `lpConfig({ ui: { tagsInput } })` and `[data-part]` CSS. */
export type TagsInputPart = "root" | "tag" | "image" | "tagText" | "hint" | "remove" | "input" | "panel" | "loading" | "option"
</script>

<script setup lang="ts">
import { useSound } from "../sound/useSound"
import LpLiveRegion from "./LpLiveRegion.vue"
import { useAnnounce } from "../composables/useAnnounce"
import { isNode, isInputElement } from "../composables/realm"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
/*
 * Free-form list of short values: emails, labels, hostnames. Typing a
 * delimiter or Enter turns the text into a tag, a paste is split into many,
 * Backspace in an empty field selects the last tag and removes it on the next
 * press, and the arrow keys walk the tags (reka TagsInput).
 *
 * Adding is the kit's own (see tags.ts) rather than reka's, so a tag that
 * fails `validate`, the limit or the duplicate policy stays in the field for
 * fixing instead of vanishing. The reason floats under the field
 * (LpFieldNotice) rather than taking a line, so a refused paste never moves
 * the form, and a repeat makes the tag it repeats pulse.
 */
import {
  PopoverAnchor,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  TagsInputInput,
  TagsInputItem,
  TagsInputItemDelete,
  TagsInputItemText,
  TagsInputRoot,
} from "reka-ui"
import { computed, nextTick, ref, useAttrs, useId, watch } from "vue"
import { useWrapped, fieldWrapperBinds, fieldMessageId, useField, useFieldControl, mergeDescribedBy } from "../composables/useField"
import { prefersReducedMotion } from "../composables/easing"
import { useFieldNotice, type FieldNoticeOptions } from "../composables/useFieldNotice"
import { useShift } from "../composables/useShift"
import { useLabels } from "../composables/useLpConfig"
import { useTextHistory } from "../composables/useTextHistory"
import { editField, useFieldMenu } from "../composables/useFieldMenu"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { useGivenClass } from "../composables/classMarks"
import { mergeClass } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpFieldNotice from "./LpFieldNotice.vue"
import FieldWrapper from "./FieldWrapper.vue"
import { BADGE_REMOVE } from "./badge"
import LpBadge from "./LpBadge.vue"
import LpIcon from "./LpIcon.vue"
import OptionContent from "./OptionContent.vue"
import { OPTION_ITEM, optionStagger, POPOVER_PANEL } from "./dropdown"
import { optionMatches, type LpOptionBase, type OptionSelection } from "./options"
import { addTags, splitTags, type TagDuplicates, type TagRejection, type TagValidator } from "./tags"
import { useOutsideGuard, usePortalTarget } from "../composables/useView"
import PanelScrollbar from "./PanelScrollbar.vue"

const tagSound = useSound()
const props = withDefaults(
  defineProps<{
    /** Contextual palette metadata; false excludes this control. */
    palette?: PaletteControlOptions
    modelValue?: string[]
    placeholder?: string
    /** Characters (or a RegExp) that end a tag while typing and split a paste. */
    delimiter?: string | readonly string[] | RegExp
    /** At most this many tags. */
    max?: number
    /**
     * "reject" keeps a repeat typed with a note, "ignore" drops it with a passing
     * note, "allow" keeps it. Either way the tag it repeats pulses.
     */
    duplicates?: TagDuplicates
    /** Return an error message to refuse a tag. */
    validate?: TagValidator
    /** Applied to each tag before it is checked and stored (trim is always applied). */
    normalize?: (tag: string) => string
    /** Turn leftover text into a tag when the field loses focus. */
    addOnBlur?: boolean
    disabled?: boolean
    invalid?: boolean
    required?: boolean
    label?: string
    hint?: string
    error?: string
    labels?: Partial<TagsInputLabels>
    /**
     * What a tag stands for: return a name (with an optional muted hint and
     * picture) to draw the tag as a person or a server rather than its raw
     * value, or null to show the value as typed. The model keeps the values.
     */
    display?: (tag: string) => OptionSelection | null | undefined
    /**
     * Suggestions offered while typing; picking one adds its `value`. Typed
     * text that matches none still becomes a tag as before. Already-added
     * values are left out of the list.
     */
    options?: LpOptionBase<string>[]
    /** Suggestions are being fetched (listen to `search` to fetch them). */
    loading?: boolean
    /** Filter `options` against the typed text here. Off when the parent narrows them itself. */
    filter?: boolean
    /** Box height and text size, as LpInput. */
    size?: "sm" | "md" | "lg"
    /**
     * Class overrides per part: root (the box), tag (one chip), image (a chip's
     * picture), tagText (its label), hint (its muted second word), remove (its ×),
     * input (where tags are typed), panel (the suggestions popover), loading (the
     * line shown while they load), option (one suggestion).
     */
    ui?: UiOverrides<TagsInputPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key). On a tag: Copy,
     * Edit (back into the field as text), Remove. On the field: its editing
     * items, Copy all, Clear all. False leaves the browser's own menu.
     */
    menu?: boolean
    /** The app's own items, below the field's (on the field, not on a tag). */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { palette: undefined, ui: undefined,
    menu: true,
    modelValue: () => [],
    delimiter: () => [",", "\n", "\t"],
    duplicates: "reject",
    addOnBlur: true,
    loading: false,
    filter: true,
    size: "md",
  },
)

const emit = defineEmits<{
  (e: "update:modelValue", value: string[]): void
  (e: "reject", rejected: TagRejection[]): void
  (e: "blur", event: FocusEvent): void
  /** The text being typed, for fetching suggestions server-side. */
  (e: "search", text: string): void
}>()

const text = useLabels<TagsInputLabels>(
  "tagsInput",
  {
    remove: "Remove {tag}",
    duplicate: "{tag} is already added",
    max: "Up to {max} items",
    added: "{tag} added",
    removed: "{tag} removed",
    loading: "Searching…",
    suggestions: "Suggestions",
  },
  () => props.labels,
)

const attrs = useAttrs()
const givenClass = useGivenClass()
const outerFieldOf = useField()
const { wrapped: hasField, kept: keepsField } = useWrapped(() => props, outerFieldOf)
/*
 * Notes go to the field that frames the control, which fades its own hint out
 * under them: this component's own LpFormField when it has a label or hint,
 * the one around it otherwise, and a notice of its own only when it stands
 * alone.
 */
const notice = useFieldNotice()
const outerField = outerFieldOf
type FieldHandle = { notify: (text: string, options?: FieldNoticeOptions) => void; clearNotice: () => void }
const ownField = ref<FieldHandle | null>(null)
function bindField(c: unknown): void {
  ownField.value = hasField.value && c ? (c as FieldHandle) : null
}
const standalone = computed(() => !hasField.value && !outerField?.value.notify)
function say(message: string, options?: FieldNoticeOptions): void {
  if (hasField.value) ownField.value?.notify(message, options)
  else if (outerField?.value.notify) outerField.value.notify(message, options)
  else notice.show(message, options)
}
function unsay(): void {
  if (hasField.value) ownField.value?.clearNotice()
  else if (outerField?.value.clearNotice) outerField.value.clearNotice()
  else notice.clear()
}
/** A refusal the user still has to act on: the text stays typed and the field reads invalid. */
const stuck = ref(false)
const announcement = useAnnounce()
const noticeId = `${useId()}-notice`

const field = useFieldControl(() => ({
  wrapped: hasField.value,
  hasMessage: !!props.error || !!props.hint,
  id: typeof attrs.id === "string" ? attrs.id : undefined,
  invalid: props.invalid || !!props.error || stuck.value,
  required: props.required,
  disabled: props.disabled,
}))

const describedBy = computed(
  () =>
    mergeDescribedBy(
      attrs["aria-describedby"],
      field.value.describedBy,
      hasField.value && field.value.id ? `${field.value.id}-notice` : undefined,
      standalone.value && notice.message.value ? noticeId : undefined,
    ),
)

const rootAttrs = computed(() => {
  const { class: _c, style: _s, id: _i, ...rest } = attrs
  return rest
})

function explain(rejected: TagRejection): string {
  if (rejected.reason === "invalid") return rejected.message ?? ""
  if (rejected.reason === "max") return text.value.max.replace("{max}", String(props.max))
  return text.value.duplicate.replace("{tag}", rejected.value)
}

const inputEl = ref<HTMLInputElement | null>(null)

/*
 * The box grows a row at a time as tags wrap, and shrinks back when they go:
 * eased rather than snapped, so the fields below glide instead of jumping.
 */
const { el: boxEl, tweening, resizing } = useShift({ axis: "height" })

/*
 * Keys follow the tag, not its position: keyed by index, removing the first
 * tag re-keyed every later one and they all replayed their entry. A repeated
 * tag (duplicates "allow") is told apart by which occurrence it is.
 */
const keyed = computed(() => {
  const seen = new Map<string, number>()
  return props.modelValue.map((tag) => {
    const n = seen.get(tag) ?? 0
    seen.set(tag, n + 1)
    return { tag, key: `${n}:${tag}`, shown: props.display?.(tag) ?? null }
  })
})

/** Draw the eye to a tag that was just typed again. */
function pulse(tag: string): void {
  if (prefersReducedMotion()) return
  const chip = boxEl.value?.querySelector<HTMLElement>(`[data-tag-key="${CSS.escape(`0:${tag}`)}"]`)
  chip?.animate(
    [
      { transform: "scale(1)", boxShadow: "0 0 0 0 transparent" },
      { transform: "scale(1.08)", boxShadow: "0 0 0 2px var(--color-ring)" },
      { transform: "scale(1)", boxShadow: "0 0 0 0 transparent" },
    ],
    { duration: 420, easing: "ease-out" },
  )
}

/**
 * Add whatever `raw` splits into; returns the text that should stay typed.
 * A picked suggestion is one value even if it holds a delimiter, so `whole`
 * skips the split.
 */
function add(raw: string, whole = false): string {
  const parts = whole ? [raw.trim()].filter(Boolean) : splitTags(raw, props.delimiter)
  if (!parts.length) return ""
  const { tags, rejected, ignored } = addTags(props.modelValue, parts, {
    max: props.max,
    duplicates: props.duplicates,
    validate: props.validate,
    normalize: props.normalize,
  })
  if (tags.length !== props.modelValue.length) {
    const added = tags.slice(props.modelValue.length)
    announcement.say(added.map((t) => text.value.added.replace("{tag}", t)).join(", "))
    emit("update:modelValue", tags)
  }
  stuck.value = rejected.length > 0
  const first = rejected[0]
  if (first) {
    say(explain(first), { tone: first.reason === "invalid" ? "danger" : "info", duration: 0 })
    // Not allowed is an error; too many or a repeat is a warning.
    tagSound.play(first.reason === "invalid" ? "error" : "warning")
    emit("reject", rejected)
  } else if (ignored.length) {
    say(text.value.duplicate.replace("{tag}", ignored[0]!))
  } else {
    unsay()
  }
  for (const r of rejected) if (r.reason === "duplicate") pulse(props.normalize ? props.normalize(r.value) : r.value)
  for (const tag of ignored) pulse(tag)
  return rejected.map((r) => r.value).join(joiner.value)
}

// Rejected parts go back into the field joined by a delimiter, so committing
// them again splits them the same way.
const joiner = computed(() => {
  const d = props.delimiter
  const visible = d instanceof RegExp ? undefined : (typeof d === "string" ? [d] : d).find((x) => x.trim())
  return visible ? `${visible} ` : " "
})

function commit(el: HTMLInputElement): void {
  el.value = add(el.value)
  sync(el)
}

/*
 * Suggestions. The list is the kit's dropdown look in a popover anchored to
 * the whole box, but the keyboard stays in the text field: ↑/↓ walk the list
 * (aria-activedescendant), Enter picks the walked-to row, and Enter with no
 * row walked to still turns the typed text into a tag. Nothing is highlighted
 * until the user arrows into the list, so free entry never gets swapped for
 * the first suggestion by accident.
 */
const draft = ref("")
const focused = ref(false)
const dismissed = ref(false)
const activeIndex = ref(-1)
const listId = `${useId()}-suggestions`
// Ctrl+Z that always works, a cleared or reformatted value included (see useTextHistory).
const history = useTextHistory(inputEl, { value: () => draft.value, enabled: () => !field.value.disabled })

function sync(el: HTMLInputElement): void {
  if (draft.value === el.value) return
  draft.value = el.value
  dismissed.value = false
  emit("search", el.value)
}

const suggestions = computed(() => {
  if (!props.options) return []
  const fresh = props.options.filter((o) => !props.modelValue.includes(o.value))
  const q = draft.value.trim()
  if (!props.filter || !q) return fresh
  return fresh.filter((o) => optionMatches(o, q))
})

const listOpen = computed(
  () =>
    !!props.options &&
    focused.value &&
    !dismissed.value &&
    !!draft.value.trim() &&
    (props.loading || suggestions.value.length > 0),
)
watch([suggestions, listOpen], () => {
  activeIndex.value = -1
})
const optionId = (i: number) => `${listId}-${i}`

function choose(opt: LpOptionBase<string>): void {
  const el = inputEl.value
  const left = add(opt.value, true)
  if (el) {
    el.value = left
    sync(el)
    el.focus()
  }
}

/** Clicks on the box itself are not "outside" the list: they are typing. */
function keepOpenInside(event: Event): void {
  guardOutside(event)
  const target = event.target
  if (isNode(target) && boxEl.value?.contains(target)) event.preventDefault()
}

function isDelimiter(data: string): boolean {
  const d = props.delimiter
  if (d instanceof RegExp) return new RegExp(d.source, d.flags.replace(/[gy]/g, "")).test(data)
  return (typeof d === "string" ? [d] : d).includes(data)
}

function onKeydown(event: KeyboardEvent): void {
  if (event.isComposing || !isInputElement(event.target)) return
  const count = suggestions.value.length
  if (listOpen.value && count) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      const step = event.key === "ArrowDown" ? 1 : -1
      activeIndex.value = activeIndex.value < 0 && step < 0 ? count - 1 : (activeIndex.value + step + count) % count
      return
    }
    const picked = suggestions.value[activeIndex.value]
    if (event.key === "Enter" && picked && !picked.disabled) {
      event.preventDefault()
      choose(picked)
      return
    }
  }
  if (event.key === "Enter" && event.target.value.trim()) {
    event.preventDefault()
    commit(event.target)
  }
}

function onBeforeInput(event: InputEvent): void {
  if (event.isComposing || !isInputElement(event.target)) return
  if (event.inputType === "insertText" && event.data && isDelimiter(event.data)) {
    event.preventDefault()
    commit(event.target)
  }
}

function onInput(event: Event): void {
  if (isInputElement(event.target)) sync(event.target)
  if (!stuck.value) return
  stuck.value = false
  unsay()
}

function onPaste(event: ClipboardEvent): void {
  const pasted = event.clipboardData?.getData("text") ?? ""
  if (!isInputElement(event.target) || !pasted) return
  if (splitTags(pasted, props.delimiter).length < 2) return
  event.preventDefault()
  const el = event.target
  const typed = el.value.slice(0, el.selectionStart ?? el.value.length) + pasted + el.value.slice(el.selectionEnd ?? el.value.length)
  el.value = add(typed)
  sync(el)
}

function onBlur(event: FocusEvent): void {
  focused.value = false
  emit("blur", event)
  if (props.addOnBlur && isInputElement(event.target) && event.target.value.trim()) commit(event.target)
}

function onFocus(): void {
  focused.value = true
  dismissed.value = false
}

const sizeCls = {
  sm: "min-h-(--size-control-sm) py-1 text-xs",
  md: "min-h-(--size-control-md) py-1.5 text-sm",
  lg: "min-h-(--size-control-lg) py-2 text-sm",
}

function onModel(value: (string | Record<string, unknown>)[] | null): void {
  const next = (value ?? []).map(String)
  const removed = props.modelValue.filter((t) => !next.includes(t))
  if (removed.length) announcement.say(removed.map((t) => text.value.removed.replace("{tag}", t)).join(", "))
  stuck.value = false
  unsay()
  emit("update:modelValue", next)
}

/*
 * The right-click menu: a tag's own (Copy, Edit, Remove, under its name) when
 * the click lands on one, else the field's. Which one is read on the
 * right-click, before the menu opens.
 */
const menuTag = ref<number | null>(null)
function aimMenu(event: MouseEvent) {
  const chip = (event.target as Element | null)?.closest?.("[data-tag-key]")
  const key = chip?.getAttribute("data-tag-key")
  const index = key == null ? -1 : keyed.value.findIndex((k) => k.key === key)
  menuTag.value = index < 0 ? null : index
}
function removeAt(index: number) {
  onModel(props.modelValue.filter((_, i) => i !== index))
}
// Edit: the tag goes back into the field as text, to change and commit again.
function editAt(index: number) {
  const tag = props.modelValue[index]
  if (tag == null) return
  removeAt(index)
  void nextTick(() => {
    const el = inputEl.value
    if (!el) return
    el.focus()
    const typed = el.value
    editField(el, 0, typed.length, typed ? `${tag}${joiner.value}${typed}` : tag, "insertReplacementText", false)
  })
}
const fieldMenu = useFieldMenu(inputEl, {
  enabled: () => props.menu,
  history,
  editable: () => !field.value.disabled,
  // A pasted list becomes tags, as with Ctrl+V.
  paste: (pasted, at) => {
    const el = inputEl.value
    if (!el || splitTags(pasted, props.delimiter).length < 2) return false
    el.value = add(el.value.slice(0, at.start) + pasted + el.value.slice(at.end))
    sync(el)
    return true
  },
  own: (menu) => [
    menu.copyItem(props.modelValue.join(joiner.value), menu.labels.value.copyAll),
    menu.clearItem(() => onModel([]), field.value.disabled || !props.modelValue.length, menu.labels.value.clearAll),
  ],
  extra: () => props.menuItems,
})
const menuList = computed<ContextMenuItemDef[]>(() => {
  if (!props.menu) return []
  const at = menuTag.value
  const tag = at == null ? undefined : props.modelValue[at]
  if (at == null || tag == null) return fieldMenu.items.value
  const shared = fieldMenu.menu
  const l = shared.labels.value
  const off = field.value.disabled
  return [
    shared.copyItem(tag),
    { label: l.edit, icon: "lucide:pencil", disabled: off, onSelect: () => editAt(at) },
    { label: l.remove, icon: "lucide:x", danger: true, shortcut: "Backspace", disabled: off, onSelect: () => removeAt(at) },
  ]
})
const menuTitle = computed(() => {
  const at = menuTag.value
  return at == null ? undefined : (keyed.value[at]?.shown?.label ?? props.modelValue[at])
})

defineExpose({ focus: () => inputEl.value?.focus(), add: (value: string) => add(value) })

// Overlays open in the window this component renders in (an LpFrame's, inside one).
const portalTo = usePortalTarget()
// What happens in another document (the page around a frame, or a frame in
// the page) is not "outside" for this layer.
const guardOutside = useOutsideGuard()

usePaletteControl({ label: () => props.label, disabled: () => field.value.disabled, invalid: () => field.value.invalid, editorProps: () => ({ label: undefined, hint: undefined, error: undefined }) })

const ui = useUi<TagsInputPart>(
  "tagsInput",
  () => ({
    root: [
      "flex w-full flex-wrap items-center gap-1.5 rounded-field-wrap border border-line bg-surface-soft px-2 text-ink lp-state-size focus-within:border-brand focus-within:ring-2 focus-within:ring-ring has-[.lp-entry:disabled]:cursor-not-allowed has-[.lp-entry:disabled]:opacity-55",
      sizeCls[props.size],
      field.value.invalid ? "border-danger focus-within:border-danger focus-within:ring-danger-soft" : "",
    ].join(" "),
    tag: "max-w-full bg-surface-raised text-ink outline-none data-[state=active]:ring-2 data-[state=active]:ring-ring",
    image: "size-4 shrink-0 rounded-full object-cover",
    tagText: "flex min-w-0 items-baseline gap-1",
    hint: "truncate font-normal text-muted",
    remove: BADGE_REMOVE,
    input: "lp-entry min-w-24 flex-1 bg-transparent px-1 outline-none placeholder:text-muted",
    panel: [POPOVER_PANEL, "z-(--z-popover) max-h-[min(18rem,var(--reka-popper-available-height,18rem))] w-(--reka-popper-anchor-width) overflow-y-auto p-1 outline-none"].join(" "),
    loading: "px-3 py-4 text-center text-sm italic text-muted",
    option: [OPTION_ITEM, "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50"].join(" "),
  }),
  () => props.ui,
)
</script>

<template>
  <FieldWrapper
    v-bind="fieldWrapperBinds(hasField, field, $props, attrs, keepsField)"
    :ref="bindField"
  >
    <LpContextMenu :items="menuList" :title="menuTitle" :touch="false" no-hint>
    <div class="relative" @contextmenu.capture="aimMenu">
      <TagsInputRoot
        v-bind="rootAttrs"
        :model-value="modelValue"
        :disabled="field.disabled"
        :required="field.required"
        :id="field.id"
        :delimiter="/(?!)/"
        data-lp-ring-owner
        :ref="(c) => (boxEl = (c as { $el?: HTMLElement } | null)?.$el ?? null)"
        :class="
          mergeClass(
            ui.root,
            hasField ? '' : givenClass(),
            tweening
              ? 'transition-[height,border-color,box-shadow] duration-fast ease-[var(--ease-emphasized)] motion-reduce:transition-none'
              : '',
            resizing ? 'overflow-hidden' : '',
          )
        "
        :style="hasField ? undefined : attrs.style"
        data-lp-tags-input
        data-part="root"
        @update:model-value="onModel"
      >
        <!-- Tags grow in when added and shrink out when removed; the ones
             already there on mount stay still (no `appear`). -->
        <TransitionGroup
          enter-active-class="animate-[chip-in_var(--duration-fast)_var(--ease-emphasized)] motion-reduce:animate-none"
          leave-active-class="animate-[chip-out_var(--duration-fast)_ease] motion-reduce:animate-none"
        >
        <!-- The chip is the kit's removable badge; reka's item and delete
             primitives ride on it (as-child, the #remove slot) because they
             own the keyboard: arrows between tags, Backspace to remove. -->
        <TagsInputItem
          v-for="{ tag, key, shown } in keyed"
          :key="key"
          as-child
          :value="tag"
        >
          <LpBadge
            removable
            :data-tag-key="key"
            :class="[ui.tag, shown?.image ? 'pl-0.5' : '']"
            data-part="tag"
          >
            <img v-if="shown?.image" :src="shown.image" alt="" :class="ui.image" data-part="image" />
            <TagsInputItemText :class="ui.tagText" data-part="tagText">
              <template v-if="shown">
                <span class="truncate">{{ shown.label }}</span>
                <span v-if="shown.hint" :class="ui.hint" data-part="hint">{{ shown.hint }}</span>
              </template>
              <span v-else class="truncate">{{ tag }}</span>
            </TagsInputItemText>
            <template #remove>
              <TagsInputItemDelete
                :aria-labelledby="undefined"
                :aria-label="text.remove.replace('{tag}', shown?.label ?? tag)"
                :class="ui.remove"
                data-part="remove"
              >
                <LpIcon name="lucide:x" :size="12" />
              </TagsInputItemDelete>
            </template>
          </LpBadge>
        </TagsInputItem>
        </TransitionGroup>
        <TagsInputInput
          :ref="(c) => (inputEl = (c as { $el?: HTMLInputElement } | null)?.$el ?? null)"
          :placeholder="modelValue.length ? undefined : placeholder"
          enterkeyhint="done"
          :aria-invalid="field.invalid || undefined"
          :aria-describedby="describedBy"
          :role="options ? 'combobox' : undefined"
          :aria-autocomplete="options ? 'list' : undefined"
          :aria-expanded="options ? listOpen : undefined"
          :aria-controls="options ? listId : undefined"
          :aria-activedescendant="listOpen && activeIndex >= 0 ? optionId(activeIndex) : undefined"
          :class="ui.input"
          data-part="input"
          @focus="onFocus"
          @keydown="onKeydown"
          @beforeinput="onBeforeInput"
          @input="onInput"
          @paste="onPaste"
          @blur="onBlur"
        />
      </TagsInputRoot>
      <LpFieldNotice v-if="standalone" :notice="notice" :id="noticeId" />
      <PopoverRoot v-if="options" :open="listOpen" @update:open="(o) => !o && (dismissed = true)">
        <PopoverAnchor v-if="boxEl" :reference="boxEl" class="hidden" />
        <PopoverPortal :to="portalTo">
          <PopoverContent
            :id="listId"
            role="listbox"
            :aria-label="text.suggestions"
            position="popper"
            side="bottom"
            align="start"
            :side-offset="6"
            :collision-padding="8"
            :class="ui.panel"
            data-part="panel"
            @open-auto-focus.prevent
            @close-auto-focus.prevent
            @interact-outside="keepOpenInside"
          >
            <PanelScrollbar />
            <div v-if="loading" :class="ui.loading" data-part="loading">
              {{ text.loading }}
            </div>
            <template v-else>
              <div
                v-for="(opt, i) in suggestions"
                :id="optionId(i)"
                :key="opt.value"
                role="option"
                :aria-selected="i === activeIndex"
                :aria-disabled="opt.disabled || undefined"
                :data-highlighted="i === activeIndex ? '' : undefined"
                :data-disabled="opt.disabled ? '' : undefined"
                :style="optionStagger(i)"
                :class="ui.option"
                data-part="option"
                @pointerdown.prevent
                @pointermove="activeIndex = i"
                @click="!opt.disabled && choose(opt)"
              >
                <OptionContent :option="opt" />
              </div>
            </template>
          </PopoverContent>
        </PopoverPortal>
      </PopoverRoot>
    </div>
    </LpContextMenu>
    <LpLiveRegion :text="announcement.text" />
  </FieldWrapper>
</template>
