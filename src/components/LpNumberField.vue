<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The number field's parts, for its `ui` prop, `lpConfig({ ui: { numberField } })` and `[data-part]` CSS. */
export type NumberFieldPart = "root" | "leading" | "stepper" | "stepperIcon" | "input" | "unit"
</script>

<script setup lang="ts">
import FieldWrapper from "./FieldWrapper.vue"
import { CONTROL_SIZE } from "./controlSize"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
// Numeric input with stepper buttons (reka NumberField). Themed via tokens.
import {
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
  NumberFieldRoot,
  useLocale,
} from "reka-ui"
import { computed, ref, toRef, useId, useAttrs } from "vue"
import FieldLeading from "./FieldLeading.vue"
import LpIcon from "./LpIcon.vue"
import { focusLeft, useOwnField, mergeDescribedBy } from "../composables/useField"
import { useLabels } from "../composables/useLpConfig"
import { useTextHistory } from "../composables/useTextHistory"
import { FieldMenu, useFieldMenuHost } from "../composables/fieldMenuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useMergedClass } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

export interface NumberFieldLabels extends Record<string, string> {
  increase: string
  decrease: string
}

const props = withDefaults(defineProps<{
    /** Contextual palette metadata; false excludes this control. */
    palette?: PaletteControlOptions
  // null = empty field (reka's native state); consumers that need a number
  // should default it themselves, the field doesn't invent a value.
  modelValue?: number | null
  min?: number
  max?: number
  /**
   * What the steppers and arrow keys add. A typed value is snapped to the
   * nearest step from `min` (or 0) when it is committed, unless `stepSnapping`
   * is false: then 0.37 stays 0.37 in a field that steps by 0.5.
   */
  step?: number
  stepSnapping?: boolean
  /**
   * How the value is shown and, with it, how far it is rounded: the field
   * commits the number it displays, so `{ maximumFractionDigits: 0 }` makes it
   * an integer field. Intl options, read in `locale` (the document's by default).
   */
  formatOptions?: Intl.NumberFormatOptions
  locale?: string
  /** Shown and focusable, not changed: typing, the steppers, arrows and the wheel all stop. */
  readonly?: boolean
  /** The wheel over a focused field steps the value unless this is set. */
  disableWheelChange?: boolean
  invertWheelChange?: boolean
  /** A step from the buttons moves focus to the input (reka's default); false keeps it on the button. */
  focusOnChange?: boolean
  /**
   * The − and + buttons. Off, the field is a plain numeric input; arrow keys
   * still step. A field narrower than 8.5rem drops them by itself: two 32 px
   * buttons left a 100 px column eleven pixels for the digits.
   */
  steppers?: boolean
  disabled?: boolean
  // The unit the number is in ("mm", "W", "mA"). It sits inside the field
  // rather than in the label, because a grid of bare boxes labelled "Width",
  // "Depth", "Weight" tells the reader nothing about which one wants grams.
  // Not part of the value: it is never typed, selected, or submitted.
  unit?: string
  /** A leading icon, as on LpInput; the `leading` slot replaces it. */
  icon?: string
  invalid?: boolean
  /** A message under the control, as on LpInput: it marks it invalid and shows under it (what `form.field()` hands it). */
  error?: string
  /** Control height, matching LpInput. */
  size?: "sm" | "md" | "lg"
  labels?: Partial<NumberFieldLabels>
  /**
   * Class overrides per part: root (the field box), leading (the icon or `leading`
   * slot), stepper (the − and + buttons), stepperIcon (their glyphs), input, unit.
   */
  ui?: UiOverrides<NumberFieldPart>
  /**
   * The right-click menu (also Shift+F10 / the menu key): the field's editing
   * items, Set to minimum / maximum (with `min` / `max`), Clear, and Reset
   * to default with `defaultValue`. False leaves the browser's own menu.
   */
  menu?: boolean
  /** The app's own items, below the field's. */
  menuItems?: ContextMenuItemDef[]
  /** The number the menu's "Reset to default" puts back. */
  defaultValue?: number
}>(), { palette: undefined, size: "md", stepSnapping: true, steppers: true, focusOnChange: true, ui: undefined, menu: true })

// The value is committed when the field loses focus or Enter is pressed, and on
// every step, not on each keystroke: "1." or "-" is not a number yet, and a
// model that followed the keys would flicker through them.
const emit = defineEmits<{
  (e: "update:modelValue", value: number | null): void
  (e: "blur", event: FocusEvent): void
}>()

// The unit is described to the input rather than merely placed beside it: on
// screen the two read as one field, and without this a reader announces "380"
// and leaves out the milliamps that make it mean anything.
const unitId = useId()

// reka names the stepper buttons "Increase" / "Decrease" in English and nothing
// else; an aria-label on the button replaces its own.
const text = useLabels<NumberFieldLabels>(
  "numberField",
  { increase: "Increase", decrease: "Decrease" },
  () => props.labels,
)

const SIZE = CONTROL_SIZE

const attrs = useAttrs()
const { field, wrapper, ownAttrs } = useOwnField(() => ({ error: props.error, invalid: props.invalid, disabled: props.disabled }))
const describedBy = computed(
  () => mergeDescribedBy(attrs["aria-describedby"], field.value.describedBy, props.unit ? unitId : undefined),
)

// The frame takes the consumer's class and style, and `name` goes to reka's
// hidden input, which submits the number itself rather than its formatted
// text and carries `required` for the form's own check; every other attribute
// (placeholder, name, aria-label, inputmode, listeners) belongs to the input,
// which is what a form, a reader and a test reach for.
const inputAttrs = computed(() => {
  const { class: _c, style: _s, id: _i, name: _n, ...rest } = attrs
  return rest
})

const inputEl = ref<HTMLInputElement | null>(null)
// The text reka shows for the model: its own locale fallback and format options.
const numberLocale = useLocale(toRef(props, "locale"))
const formatter = computed(() => new Intl.NumberFormat(numberLocale.value, props.formatOptions))
// Ctrl+Z that always works, a cleared or reformatted value included (see useTextHistory).
const history = useTextHistory(inputEl, {
  value: () => (props.modelValue == null || Number.isNaN(props.modelValue) ? "" : formatter.value.format(props.modelValue)),
  enabled: () => !field.value.disabled && !props.readonly,
})

/*
 * The right-click menu. Text edits (cut, paste) go through the input as
 * typing does and are committed as typing is; the number items (min, max,
 * reset, clear) set the value itself, as the steppers do.
 */
const editable = () => !field.value.disabled && !props.readonly
const menuHost = useFieldMenuHost(inputEl, {
  enabled: () => props.menu,
  history,
  editable,
  defaultValue: () => (props.defaultValue == null ? undefined : formatter.value.format(props.defaultValue)),
  reset: () => emit("update:modelValue", props.defaultValue ?? null),
  clear: () => emit("update:modelValue", null),
  own: (menu) => {
    const l = menu.labels.value
    const bound = (key: "setMin" | "setMax", value: number | undefined, icon: string): ContextMenuItemDef[] =>
      value == null || !Number.isFinite(value)
        ? []
        : [{ label: l[key].replace("{value}", formatter.value.format(value)), icon, disabled: !editable() || props.modelValue === value, onSelect: () => emit("update:modelValue", value) }]
    return [...bound("setMin", props.min, "lucide:arrow-down-to-line"), ...bound("setMax", props.max, "lucide:arrow-up-to-line")]
  },
  extra: () => props.menuItems,
})

function onFocusOut(event: FocusEvent) {
  if (focusLeft(event)) emit("blur", event)
}

// The field is full-width with its own control frame — the two things a consumer laying out a compact numeric column needs to change.
const ui = useUi<NumberFieldPart>(
  "numberField",
  () => ({
    root: [
      "@container flex w-full items-center rounded-control border bg-surface-soft lp-state-size focus-within:ring-2 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-55",
      SIZE[props.size],
      field.value.invalid
        ? "border-danger focus-within:border-danger focus-within:ring-danger-soft"
        : "border-line focus-within:border-brand focus-within:ring-ring",
    ].join(" "),
    leading: "pl-2.5",
    stepper: "group grid h-full w-8 shrink-0 place-items-center @max-[8.5rem]:hidden text-muted lp-state hover:text-ink disabled:opacity-40",
    stepperIcon: "transition-transform duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] group-active:scale-75 motion-reduce:group-active:scale-100",
    input:
      "lp-entry min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none",
    unit: "shrink-0 pr-1 text-xs text-muted",
  }),
  () => props.ui,
)

const rootClass = useMergedClass(() => ui.value.root, () => ownAttrs())

usePaletteControl({ disabled: () => field.value.disabled, invalid: () => field.value.invalid })
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <NumberFieldRoot
    :model-value="modelValue ?? undefined"
    :min="min"
    :max="max"
    :step="step"
    :step-snapping="stepSnapping"
    :readonly="readonly"
    :disable-wheel-change="disableWheelChange"
    :invert-wheel-change="invertWheelChange"
    :focus-on-change="focusOnChange"
    :format-options="formatOptions"
    :locale="locale"
    :disabled="field.disabled"
    :required="field.required"
    data-lp-ring-owner
    data-lp-number-field
    data-part="root"
    :class="rootClass"
    :style="ownAttrs() ? attrs.style : undefined"
    :name="typeof attrs.name === 'string' ? attrs.name : undefined"
    @update:model-value="(v) => emit('update:modelValue', Number.isNaN(v) ? null : (v ?? null))"
    @focusout="onFocusOut"
  >
    <FieldLeading :icon="icon" :class="ui.leading" data-part="leading">
      <template v-if="$slots.leading" #default><slot name="leading" /></template>
    </FieldLeading>
    <NumberFieldDecrement
      v-if="steppers"
      :aria-label="text.decrease"
      :class="ui.stepper"
      data-part="stepper"
    >
      <LpIcon
        name="lucide:minus"
        :size="15"
        :class="ui.stepperIcon"
        data-part="stepperIcon"
      />
    </NumberFieldDecrement>
    <NumberFieldInput
      :ref="(c) => (inputEl = (c as { $el?: HTMLInputElement } | null)?.$el ?? null)"
      v-bind="inputAttrs"
      :id="field.id"
      :aria-describedby="describedBy"
      :aria-invalid="field.invalid || undefined"
      data-part="input"
      :class="[ui.input, steppers ? 'text-center @max-[8.5rem]:px-3 @max-[8.5rem]:text-left' : icon || $slots.leading ? 'pl-2 pr-3' : 'px-3']"
      @contextmenu="menuHost.onContextMenu"
    />
    <!-- The unit sits between the value and the increment button, so a long one
         narrows the field rather than covering the digits. Not focusable and
         not part of the value: it is read, never typed. -->
    <span v-if="unit" :id="unitId" :class="[ui.unit, !steppers && 'pr-3']" data-part="unit">{{ unit }}</span>
    <NumberFieldIncrement
      v-if="steppers"
      :aria-label="text.increase"
      :class="ui.stepper"
      data-part="stepper"
    >
      <LpIcon
        name="lucide:plus"
        :size="15"
        :class="ui.stepperIcon"
        data-part="stepperIcon"
      />
    </NumberFieldIncrement>
  </NumberFieldRoot>
  <FieldMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </FieldWrapper>
</template>
