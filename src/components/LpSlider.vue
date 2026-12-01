<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
import FieldWrapper from "./FieldWrapper.vue"
import SliderRail from "./SliderRail.vue"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
// Single-value slider (reka Slider). reka models value as an array; we expose
// a plain number for the common single-thumb case. Themed via tokens.
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from "reka-ui"
import { computed } from "vue"
import { formatNumber } from "./format"
import { useLocale } from "../composables/useLocale"
import { useOwnField, mergeDescribedBy } from "../composables/useField"
import { useMergedAttrs } from "../composables/useMergedClass"
import { SLIDER_GLIDE, useSliderDrag } from "./slider"

const props = withDefaults(
  defineProps<{
    /** Contextual palette metadata; false excludes this control. */
    palette?: PaletteControlOptions
    modelValue?: number
    min?: number
    max?: number
    step?: number
    disabled?: boolean
    /** A message under the control, as on LpInput: it marks it invalid and shows under it (what `form.field()` hands it). */
    error?: string
    /** Accessible name for the thumb when there's no visible label. */
    ariaLabel?: string
    /**
     * `field`: the slider is a whole control row, a knob on an instrument
     * panel. The fill is the value, the name sits inside at the start and the
     * reading at the end ("Bend 60"); drag anywhere along it, or use the keys.
     */
    variant?: "rail" | "field"
    /** `field`: the name inside the row (also its accessible name). */
    label?: string
    /** `field`: how the reading is written (default: the number, in the locale). */
    format?: (value: number) => string
  }>(),
  { palette: undefined, modelValue: 0, min: 0, max: 100, step: 1, variant: "rail" },
)

const emit = defineEmits<{
  // fires live while dragging
  (e: "update:modelValue", value: number): void
  // fires once on release (reka valueCommit) — for commit-vs-preview splits
  (e: "change", value: number): void
}>()

function onUpdate(v: number[] | undefined) {
  if (v && v.length) emit("update:modelValue", v[0])
}
function onCommit(v: number[] | undefined) {
  if (v && v.length) emit("change", v[0])
}

const { field, wrapper, ownAttrs } = useOwnField(() => ({ error: props.error, disabled: props.disabled }))

// A slider is full-width by default; putting one in a toolbar means constraining it, and a fixed h-5 has to yield to a denser row.
const { class: rootClass, attrs: rest } = useMergedAttrs(
  () =>
    props.variant === "field"
      ? `group/knob relative flex h-9 w-full cursor-ew-resize touch-none select-none items-center overflow-hidden rounded-control bg-surface-soft text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring data-[disabled]:cursor-not-allowed data-[disabled]:opacity-55 ${SLIDER_GLIDE}`
      : `lp-tap relative flex h-5 w-full touch-none select-none items-center data-[disabled]:opacity-55 ${SLIDER_GLIDE}`,
  () => ownAttrs(),
)
const locale = useLocale()
const reading = computed(() => (props.format ? props.format(props.modelValue) : formatNumber(props.modelValue, locale.value)))
const { dragging, onPointerDown } = useSliderDrag()

usePaletteControl({ disabled: () => field.value.disabled })
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <SliderRoot
    :model-value="[props.modelValue]"
    :min="min"
    :max="max"
    :step="step"
    :disabled="field.disabled"
    :class="rootClass"
    v-bind="rest"
    :data-dragging="dragging || undefined"
    @pointerdown="onPointerDown"
    @update:model-value="onUpdate"
    @value-commit="onCommit"
  >
    <template v-if="variant === 'field'">
      <!-- The row is the track: the fill is the value, the name and the reading ride on top. -->
      <SliderTrack class="absolute inset-0">
        <SliderRange class="absolute inset-y-0 bg-ink/[0.08] transition-colors duration-[var(--duration-fast)] group-hover/knob:bg-ink/[0.11] group-data-[dragging]/knob:bg-ink/[0.13]" data-part="fill" />
      </SliderTrack>
      <span class="pointer-events-none relative ms-3 truncate text-muted-strong" data-part="label">{{ label }}</span>
      <span class="pointer-events-none relative me-3 ms-auto shrink-0 tabular-nums text-ink" data-part="reading">{{ reading }}</span>
      <SliderThumb
        :id="field.id"
        :aria-label="ariaLabel ?? label"
        :aria-labelledby="ariaLabel || label ? undefined : field.labelId"
        :aria-valuetext="reading"
        :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
        class="block h-3.5 w-0.5 -translate-x-1.5 rounded-pill bg-ink/35 outline-none transition-[background-color,height] duration-[var(--duration-fast)] group-hover/knob:bg-ink/55 group-data-[dragging]/knob:h-4.5 group-data-[dragging]/knob:bg-ink/70 rtl:translate-x-1.5"
        data-part="thumb"
      />
    </template>
    <SliderRail v-if="variant !== 'field'" />
    <SliderThumb
      v-if="variant !== 'field'"
      :id="field.id"
      :aria-label="ariaLabel"
      :aria-labelledby="ariaLabel ? undefined : field.labelId"
      :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
      class="block size-4 rounded-pill border-2 border-brand bg-surface shadow outline-none transition-transform duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] hover:scale-110 active:scale-95 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:hover:scale-100 motion-reduce:active:scale-100"
    />
  </SliderRoot>
  </FieldWrapper>
</template>
