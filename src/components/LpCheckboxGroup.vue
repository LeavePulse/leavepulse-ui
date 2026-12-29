<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The checkbox group's parts, for its `ui` prop, `lpConfig({ ui: { checkboxGroup } })` and `[data-part]` CSS. */
export type CheckboxGroupPart = "root" | "option" | "label" | "marker" | "icon"
</script>

<script setup lang="ts">
/*
 * Several checkboxes as one value: permissions on a role, flags on a server,
 * the channels a notification goes to.
 *
 *   <LpCheckboxGroup v-model="channels" :options="[{ value: 'discord', label: 'Discord' }, …]" />
 *
 * - `v-model` is the array of values ticked, in the order of `options`.
 * - `variant="cards"` lays them out as cards (icon, title, description), the
 *   same as LpRadioGroup's, so a page mixing the two reads as one form.
 * - A group to a screen reader, named by its LpFormField label; each box
 *   keeps its own label and description. `error` marks it invalid as LpInput's.
 */
import { computed } from "vue"
import { useLabels } from "../composables/useLpConfig"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { detachField, mergeDescribedBy, useOwnField } from "../composables/useField"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import FieldWrapper from "./FieldWrapper.vue"
import LpIcon from "./LpIcon.vue"
import LpCheckbox from "./LpCheckbox.vue"
import { CHOICE_CARD, CHOICE_GRID, CHOICE_MARKER, FIRST_LINE, choiceMarker, type ChoiceMarker, type LpOptionBase } from "./options"

export interface CheckboxGroupOption extends LpOptionBase<string> {
  label: string
}

/** Wording of LpCheckboxGroup's right-click menu. */
export type CheckboxGroupLabels = { selectAll: string; clear: string }

const props = withDefaults(
  defineProps<{
    options: CheckboxGroupOption[]
    disabled?: boolean
    error?: string
    /** Marks it invalid without a message of its own (what `form.field()` hands it beside `error`). */
    invalid?: boolean
    variant?: "list" | "cards"
    orientation?: "vertical" | "horizontal"
    /**
     * An ordinal before each option's label, in a tile that fills when the
     * option is ticked: `letter` (A, B, C: a quiz where several are right),
     * `number`, or a function of the option's index.
     */
    marker?: ChoiceMarker
    labels?: Partial<CheckboxGroupLabels>
    /**
     * Class overrides per part: root (the group), option (one LpCheckbox, its row
     * or card; reached in CSS as its `[data-lp-checkbox]`), label (an option's label line), marker (the ordinal's tile), icon (an option's icon).
     */
    ui?: UiOverrides<CheckboxGroupPart>
  }>(),
  { variant: "list", orientation: "vertical", ui: undefined },
)
const model = defineModel<string[]>({ default: () => [] })
// A form that has not loaded yet holds null or nothing: that is no box ticked, not a crash.
const picked = computed<string[]>(() => model.value ?? [])

const { field, wrapper, ownAttrs } = useOwnField(() => ({ error: props.error, invalid: props.invalid, disabled: props.disabled }))
// The boxes are the group's, not each a control of the LpFormField around it.
detachField()

const labels = useLabels<CheckboxGroupLabels>("checkboxGroup", { selectAll: "Select all", clear: "Clear" }, () => props.labels)
const pickable = computed(() => props.options.filter((o) => !o.disabled).map((o) => o.value))
const menu = computed<ContextMenuItemDef[]>(() =>
  props.disabled
    ? []
    : [
        { label: labels.value.selectAll, icon: "lucide:check-check", disabled: pickable.value.every((v) => picked.value.includes(v)), onSelect: () => (model.value = props.options.map((o) => o.value).filter((v) => pickable.value.includes(v) || picked.value.includes(v))) },
        { label: labels.value.clear, icon: "lucide:x", disabled: !picked.value.length, onSelect: () => (model.value = props.options.filter((o) => o.disabled && picked.value.includes(o.value)).map((o) => o.value)) },
      ],
)

function toggle(value: string, on: boolean) {
  const set = new Set(picked.value)
  if (on) set.add(value)
  else set.delete(value)
  model.value = props.options.map((o) => o.value).filter((v) => set.has(v))
}

const ui = useUi<CheckboxGroupPart>(
  "checkboxGroup",
  () => ({
    root:
      props.variant === "cards"
        ? CHOICE_GRID
        : props.orientation === "horizontal"
          ? "flex flex-wrap gap-x-5 gap-y-2"
          : "flex flex-col gap-2",
    option: props.variant === "cards" ? CHOICE_CARD : "",
    label: "inline-flex min-w-0 items-center gap-2",
    icon: "shrink-0 text-muted",
    marker: CHOICE_MARKER,
  }),
  () => props.ui,
)

const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root, () => ownAttrs())
</script>

<template>
  <FieldWrapper v-bind="wrapper">
    <LpContextMenu :items="menu">
    <div
      role="group"
      :aria-labelledby="field.labelId"
      :aria-invalid="field.invalid || undefined"
      :class="rootClass"
      v-bind="rest"
      :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
      data-lp-checkbox-group
      data-part="root"
    >
      <!-- Each option is an LpCheckbox: its box, label, description and motion, laid out as a card when asked. -->
      <LpCheckbox
        v-for="(opt, i) in options"
        :key="opt.value"
        :model-value="picked.includes(opt.value)"
        :disabled="opt.disabled || field.disabled"
        :description="opt.description"
        :ui="variant === 'cards' ? { control: FIRST_LINE.control } : undefined"
        :class="[ui.option, opt.disabled ? 'cursor-not-allowed text-muted' : '']"
        @update:model-value="(on: boolean) => toggle(opt.value, on)"
      >
        <span :class="[ui.label, variant === 'cards' ? 'font-medium' : '']" data-part="label">
          <span v-if="marker" :class="ui.marker" data-part="marker">{{ choiceMarker(marker, i) }}</span>
          <LpIcon v-if="opt.icon" :name="opt.icon" :size="16" :class="ui.icon" data-part="icon" />{{ opt.label }}
        </span>
      </LpCheckbox>
    </div>
    </LpContextMenu>
  </FieldWrapper>
</template>
