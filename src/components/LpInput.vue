<script lang="ts">
export default { inheritAttrs: false }

/** Wording of the input's clear button. */
export type InputLabels = {
  clear: string
}

/** The input's parts, for its `ui` prop, `lpConfig({ ui: { input } })` and `[data-part]` CSS. */
export type InputPart = "root" | "prefix" | "leading" | "input" | "clear" | "counter" | "suffix"
</script>

<script setup lang="ts">
import { CONTROL_SIZE } from "./controlSize"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
import { tv, type VariantProps } from "tailwind-variants"
import { computed, ref, useAttrs, useId, useSlots } from "vue"
import { fieldWrapperBinds, isAttrOn, mergeDescribedBy, useField, useFieldControl, useWrapped } from "../composables/useField"
import { useLabels } from "../composables/useLpConfig"
import { useInputFilter } from "../composables/useInputFilter"
import { DEFAULT_MASK_TOKENS, useInputMask, type MaskSpec, type MaskTokens } from "../composables/useInputMask"
import { useGivenClass } from "../composables/classMarks"
import { mergeClass } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import FieldWrapper from "./FieldWrapper.vue"
import FieldLeading from "./FieldLeading.vue"
import CharCounter from "./CharCounter.vue"
import { useTextHistory } from "../composables/useTextHistory"
import { FieldMenu, useFieldMenuHost } from "../composables/fieldMenuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useFieldDraft } from "../composables/useFormDraft"
import LpCollapse from "./LpCollapse.vue"
import LpIcon from "./LpIcon.vue"
import FieldMentions, { type MentionLabels, type MentionPick, type MentionSource } from "./FieldMentions.vue"

// Single source of truth for the field shell — bare input and adorned input
// (e.g. LpPasswordInput) both use it, so the look never drifts.
const shell = tv({
  base: [
    "flex w-full items-center bg-surface-soft text-ink",
    // `overflow-hidden` because rounding a box does NOT clip what is inside it:
    // the shell carries the radius while the bare <input> is square, so any
    // paint of its own — the background a browser applies to an autofilled
    // field, most visibly — reached into the rounded corners.
    "overflow-hidden rounded-field border border-line",
    "lp-state-size",
    "focus-within:border-brand focus-within:ring-2 focus-within:ring-ring",
    "has-[.lp-entry:disabled]:cursor-not-allowed has-[.lp-entry:disabled]:opacity-55",
  ],
  variants: {
    size: CONTROL_SIZE,
    invalid: {
      true: "border-danger focus-within:border-danger focus-within:ring-danger-soft",
    },
  },
  defaultVariants: { size: "md" },
})

const padX = { sm: "px-2.5", md: "px-3", lg: "px-3.5" } as const

type InputVariants = VariantProps<typeof shell>

const props = withDefaults(
  defineProps<{
    /** Contextual palette metadata; false excludes this control. */
    palette?: PaletteControlOptions
    modelValue?: string
    size?: InputVariants["size"]
    invalid?: boolean
    placeholder?: string
    type?: string
    disabled?: boolean
    // Optional label/hint/error wraps the field in LpFormField. `icon` renders
    // a leading icon (ignored when the `leading` slot is provided).
    label?: string
    hint?: string
    error?: string
    icon?: string
    /** Show an accessible clear button, returning focus to the input. */
    clearable?: boolean
    labels?: Partial<InputLabels>
    /**
     * Marks the label with the required indicator. The attribute still reaches
     * the underlying <input> for native validation; this only makes the field
     * read as required.
     */
    required?: boolean
    /**
     * RegExp/string the whole value must match to be valid. Validation only —
     * never blocks typing; a non-matching non-empty value shows the invalid
     * style + aria-invalid. A bare string is anchored, like HTML `pattern`.
     */
    pattern?: RegExp | string
    /**
     * One-char RegExp of allowed characters (e.g. /[0-9]/). Hard-blocks
     * disallowed input/paste at the source — cursor- and IME-safe.
     */
    restrict?: RegExp
    /**
     * Format-as-you-type mask ("+0 (000) 000-00-00", a list, or a function of
     * the raw value). The model holds the masked text; `update:raw` carries
     * the accepted characters alone.
     */
    mask?: MaskSpec
    /** Extra or replacement mask tokens, one-character RegExps by key. */
    maskTokens?: MaskTokens
    /**
     * Fixed text attached to the start or end of the field, inside its border:
     * "https://", ".leavepulse.net", "MB". The `#prefix`/`#suffix` slots take a
     * control instead (a unit select, a Test button); they sit flush, sharing
     * the field's border and focus ring.
     */
    prefix?: string
    suffix?: string
    /** Count characters as they are typed, "n/max" with the `maxlength` attribute. */
    counter?: boolean
    /**
     * Keep what is typed across a reload under this key (the kit's storage):
     * a half-written message or note survives a refresh. Handed back when the
     * field mounts empty; dropped once it is empty again (sent or cleared).
     */
    draftKey?: string
    /**
     * Classes for the parts: root (the field's bordered shell), prefix,
     * leading (the leading icon's box), input (the native input), clear (the
     * clear button), counter, suffix.
     */
    ui?: UiOverrides<InputPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): Undo, Redo, Cut,
     * Copy, Paste, Select all, Clear, and Reset to default with
     * `defaultValue`. False leaves the browser's own menu; Shift+right-click
     * shows the browser's one either way (spell-check). Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the field's. */
    menuItems?: ContextMenuItemDef[]
    /** The value the menu's "Reset to default" puts back. */
    defaultValue?: string
    /** Offer Cut and Copy in the menu. Default: on, but for a masked password. */
    menuCopy?: boolean
    /**
     * Suggestions under the caret, as on LpTextarea: a trigger character
     * opens a list of what its `search` finds; ↑ ↓, Enter or Tab, Escape.
     * Text-like types only. `#mention` draws a row.
     */
    mentions?: MentionSource[]
    /** Wording of the suggestions (the kit's `mentions` labels, here for this field). */
    mentionLabels?: Partial<MentionLabels>
  }>(),
  { palette: undefined, type: "text", size: "md", menu: true, menuCopy: undefined },
)

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void
  (e: "update:raw", value: string): void
  /** A suggestion from `mentions` went into the text. */
  (e: "mention", pick: MentionPick): void
}>()

const { isInvalid, onBeforeInput, onInput: filterInput, onCompositionEnd, onPaste } = useInputFilter({
  pattern: () => props.pattern,
  restrict: () => props.restrict,
})

const masking = useInputMask({
  mask: () => props.mask,
  tokens: () => (props.maskTokens ? { ...DEFAULT_MASK_TOKENS, ...props.maskTokens } : undefined),
  onChange: (_masked, raw) => emit("update:raw", raw),
})
const shown = computed(() => (masking.active.value ? masking.format(props.modelValue).masked : props.modelValue))

function onBefore(event: InputEvent): void {
  onBeforeInput(event)
  if (!event.defaultPrevented) masking.onBeforeInput(event)
  if (event.defaultPrevented && masking.active.value) {
    emit("update:modelValue", (event.target as HTMLInputElement).value)
  }
}

function onInputEvent(event: Event): void {
  // `restrict` first: it sees what was typed, and the mask then lays out what
  // is left, putting back any literal the clean-up took along.
  filterInput(event)
  if (masking.active.value) masking.onInput(event)
  emit("update:modelValue", (event.target as HTMLInputElement).value)
}

function onComposed(event: CompositionEvent): void {
  onCompositionEnd(event)
  if (!masking.active.value) return
  masking.onCompositionEnd(event)
  emit("update:modelValue", (event.target as HTMLInputElement).value)
}

// Pattern failure folds into the same invalid state as the explicit prop/error.
const patternInvalid = computed(() => isInvalid(props.modelValue))

const slots = useSlots()
const attrs = useAttrs()
const givenClass = useGivenClass()
const hasLeading = computed(() => !!slots.leading || !!props.icon)
const hasTrailing = computed(() => !!slots.trailing || showClear.value)
const outerFieldOf = useField()
const { wrapped: hasField, kept: keepsField } = useWrapped(() => props, outerFieldOf)
const field = useFieldControl(() => ({
  wrapped: hasField.value,
  hasMessage: !!props.error || !!props.hint,
  id: typeof attrs.id === "string" ? attrs.id : undefined,
  invalid: props.invalid || !!props.error || patternInvalid.value,
  required: props.required,
  disabled: props.disabled,
}))
const text = useLabels<InputLabels>("input", { clear: "Clear" }, () => props.labels)
const showClear = computed(() => props.clearable && !!props.modelValue && !field.value.disabled && !isAttrOn(attrs.readonly) && !isAttrOn(attrs.readOnly))
const isInvalidState = computed(() => field.value.invalid)
const ui = useUi<InputPart>(
  "input",
  () => ({
    root: shell({ size: props.size, invalid: isInvalidState.value }),
    prefix: "flex shrink-0 items-center self-stretch border-e border-line bg-surface text-muted",
    leading: "",
    input: "lp-autofill lp-entry min-w-0 flex-1 self-stretch bg-transparent outline-none placeholder:text-muted",
    clear: "lp-tap shrink-0 rounded-inner p-1 text-muted outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
    counter: "px-1.5",
    suffix: "flex shrink-0 items-center self-stretch border-s border-line bg-surface text-muted",
  }),
  () => props.ui,
)

// class/style belong to the wrapper (so `<LpInput class="...">` lays out the
// whole field); every other attr (autocomplete, name, @keyup, inputmode…) goes
// to the real <input>.
// A search field's Enter key reads "Search" on a phone keyboard unless the
// caller names another.
const inputAttrs = computed(() => {
  const { class: _c, style: _s, ...rest } = attrs
  if (props.type === "search" && rest.enterkeyhint == null && rest.enterKeyHint == null) return { enterkeyhint: "search", ...rest }
  return rest
})

const maxLength = computed(() => {
  const raw = attrs.maxlength ?? attrs.maxLength
  const n = Number(raw)
  return raw != null && Number.isFinite(n) && n > 0 ? n : undefined
})
const counterId = `${useId()}-counter`
const hasPrefix = computed(() => !!props.prefix || !!slots.prefix)
const hasSuffix = computed(() => !!props.suffix || !!slots.suffix)

const inputEl = ref<HTMLInputElement | null>(null)
// Ctrl+Z that always works, a cleared or reformatted value included (see useTextHistory).
const history = useTextHistory(inputEl, { value: () => shown.value ?? "", enabled: () => !field.value.disabled && !isAttrOn(attrs.readonly) })
// The right-click menu, acting on the input itself so the mask, `restrict` and the history above see its edits.
const menuHost = useFieldMenuHost(inputEl, {
  enabled: () => props.menu,
  history,
  copyable: () => props.menuCopy ?? props.type !== "password",
  defaultValue: () => props.defaultValue,
  extra: () => props.menuItems,
})
// A draft kept across a reload, with `draftKey`.
useFieldDraft({ key: () => props.draftKey, value: () => props.modelValue, restore: (text) => emit("update:modelValue", text) })
function clear() {
  if (!showClear.value) return
  emit("update:modelValue", "")
  if (masking.active.value) emit("update:raw", "")
  inputEl.value?.focus()
}
defineExpose({
  focus: (options?: FocusOptions) => inputEl.value?.focus(options),
  blur: () => inputEl.value?.blur(),
  select: () => inputEl.value?.select(),
  input: inputEl,
})

usePaletteControl({ label: () => props.label, disabled: () => field.value.disabled, invalid: () => field.value.invalid, available: () => !['password', 'hidden'].includes(props.type), editorProps: () => ({ label: undefined, hint: undefined, error: undefined }) })
</script>

<template>
  <FieldWrapper
    v-bind="fieldWrapperBinds(hasField, field, $props, attrs, keepsField)"
  >
    <!-- The menu on the whole shell, so a right-click on its icon or padding opens it too. -->
    <div
      data-lp-ring-owner
      data-lp-input
      data-part="root"
      :class="mergeClass(ui.root, hasLeading && !hasPrefix ? 'pl-2.5' : '', (hasTrailing || counter) && !hasSuffix ? 'pr-1.5' : '', hasField ? '' : givenClass())"
      :style="hasField ? undefined : attrs.style"
      @contextmenu="menuHost.onContextMenu"
    >
      <div
        v-if="hasPrefix"
        :class="[ui.prefix, prefix ? padX[size ?? 'md'] : '']"
        data-part="prefix"
      >
        <slot name="prefix">{{ prefix }}</slot>
      </div>
      <FieldLeading v-if="!hasPrefix || hasLeading" :icon="icon" :class="ui.leading" data-part="leading">
        <template v-if="$slots.leading" #default><slot name="leading" /></template>
      </FieldLeading>
      <input
        ref="inputEl"
        data-part="input"
        v-bind="inputAttrs"
        :id="field.id"
        :type="type"
        :value="shown"
        :placeholder="placeholder"
        :disabled="field.disabled"
        :required="field.required || undefined"
        :aria-invalid="isInvalidState || undefined"
        :aria-describedby="mergeDescribedBy(attrs['aria-describedby'], field.describedBy, counter ? counterId : undefined)"
        :class="[
          ui.input,
          clearable && '[&::-webkit-search-cancel-button]:hidden',
          hasLeading ? 'pl-2' : padX[size ?? 'md'],
          hasTrailing || counter ? '' : padX[size ?? 'md'],
        ]"
        @beforeinput="onBefore"
        @paste="onPaste"
        @compositionend="onComposed"
        @input="onInputEvent"
      />
      <slot name="trailing" />
      <button v-if="showClear" type="button" :aria-label="text.clear" :class="ui.clear" data-part="clear" @pointerdown.prevent @click="clear">
        <LpIcon name="lucide:x" :size="size === 'sm' ? 12 : 16" />
      </button>
      <!-- Folds in and out sideways when `counter` is switched, and the text widens to fill. -->
      <LpCollapse :open="counter" axis="width" class="flex shrink-0">
        <CharCounter :id="counterId" :value="modelValue" :max="maxLength" :class="ui.counter" data-part="counter" />
      </LpCollapse>
      <div
        v-if="hasSuffix"
        :class="[ui.suffix, suffix ? padX[size ?? 'md'] : '']"
        data-part="suffix"
      >
        <slot name="suffix">{{ suffix }}</slot>
      </div>
    </div>
    <FieldMentions v-if="mentions?.length" :field="inputEl" :sources="mentions" :labels="mentionLabels" @mention="emit('mention', $event)">
      <template v-if="$slots.mention" #mention="slotProps"><slot name="mention" v-bind="slotProps" /></template>
    </FieldMentions>
    <FieldMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </FieldWrapper>
</template>
