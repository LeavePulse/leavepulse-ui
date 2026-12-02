<script lang="ts">
// The consumer's `class` is merged into the root's own rather than appended to
// it, so opt out of the automatic pass-through that would add it a second
// time, unmerged.
export default { inheritAttrs: false }

/** The radio's parts, for its `ui` prop, `lpConfig({ ui: { radio } })` and `[data-part]` CSS. */
export type RadioPart = "root" | "control" | "indicator" | "dot"
</script>

<script setup lang="ts">
import { RadioGroupIndicator, RadioGroupItem } from "reka-ui"
import { useMergedAttrs, mergeClass } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

// A single radio item with a slot for rich content (icon, badges, multi-line).
// Must be placed inside an <LpRadioGroup> (or a reka-ui RadioGroupRoot), which
// owns the selected value. The default slot replaces the plain label.
const props = defineProps<{
  value: string
  label?: string
  disabled?: boolean
  /** Class overrides per part: root (the label row), control (the round box), indicator (what holds the dot), dot (the filled centre). */
  ui?: UiOverrides<RadioPart>
}>()

const ui = useUi<RadioPart>(
  "radio",
  () => ({
    root: "group/radio inline-flex cursor-pointer items-center gap-2 text-sm text-ink lp-state",
    control:
      "lp-tap flex size-[18px] shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface-soft outline-none lp-press not-data-[state=checked]:group-hover/radio:border-brand active:scale-90 motion-reduce:active:scale-100 focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:border-brand disabled:cursor-not-allowed disabled:opacity-55",
    indicator: "flex data-[state=checked]:animate-[indicator-in_140ms_var(--ease-emphasized)]",
    dot: "size-2 rounded-full bg-brand",
  }),
  () => props.ui,
)

// The label sits a fixed distance from the control, which a dense list of
// options needs to close up — `class="gap-1"` should win over the default.
const { class: rootClass, attrs: rest } = useMergedAttrs(() =>
  mergeClass(ui.value.root, props.disabled ? "cursor-not-allowed opacity-55" : ""),
)
</script>

<template>
  <label
    :class="rootClass"
    data-lp-radio
    data-part="root"
    v-bind="rest"
  >
    <RadioGroupItem
      :value="value"
      :disabled="disabled"
      :class="ui.control"
      data-part="control"
    >
      <RadioGroupIndicator :class="ui.indicator" data-part="indicator">
        <span :class="ui.dot" data-part="dot" />
      </RadioGroupIndicator>
    </RadioGroupItem>
    <slot>{{ label }}</slot>
  </label>
</template>
