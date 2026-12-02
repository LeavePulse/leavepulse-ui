<script lang="ts">
export default { inheritAttrs: false }

/** The textarea's parts, for its `ui` prop, `lpConfig({ ui: { textarea } })` and `[data-part]` CSS. */
export type TextareaPart = "control" | "counter"
</script>

<script setup lang="ts">
import { nodeWindow } from "../composables/realm"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
import { computed, nextTick, onMounted, ref, useAttrs, useId, watch } from "vue"
import { wrapsItself, useField, fieldWrapperBinds, useFieldControl, mergeDescribedBy } from "../composables/useField"
import { mergeClass } from "../composables/useMergedClass"
import FieldWrapper from "./FieldWrapper.vue"
import CharCounter from "./CharCounter.vue"
import { useTextHistory } from "../composables/useTextHistory"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(defineProps<{
    /** Contextual palette metadata; false excludes this control. */
    palette?: PaletteControlOptions
  modelValue?: string
  placeholder?: string
  rows?: number
  invalid?: boolean
  disabled?: boolean
  label?: string
  hint?: string
  error?: string
  /**
   * Marks the label with the required indicator; the attribute still reaches
   * the <textarea> for native validation.
   */
  required?: boolean
  /**
   * Grows with what is typed, wrapped lines included, from `rows` up to
   * `maxRows`, then scrolls; the drag handle goes, since the height is the
   * text's. For a composer, where a fixed box is either cramped or empty.
   */
  autosize?: boolean
  maxRows?: number
  /** Count characters as they are typed, "n/max" with the `maxlength` attribute, under the box. */
  counter?: boolean
  /** Class overrides per part: control (the <textarea>), counter (the row holding the character count). The label and messages are LpFormField's. */
  ui?: UiOverrides<TextareaPart>
}>(), { palette: undefined, maxRows: 8, ui: undefined })

defineEmits<{ (e: "update:modelValue", value: string): void }>()

const outerFieldOf = useField()
const hasField = computed(() => wrapsItself(props, outerFieldOf))

// class/style lay out the field when there is one, and style the <textarea>
// when it stands alone; every other attr (name, maxlength, autofocus, @blur…)
// belongs to the <textarea> itself.
const attrs = useAttrs()
const textareaAttrs = computed(() => {
  const { class: _c, style: _s, ...rest } = attrs
  return rest
})

const field = useFieldControl(() => ({
  wrapped: hasField.value,
  hasMessage: !!props.error || !!props.hint,
  id: typeof attrs.id === "string" ? attrs.id : undefined,
  invalid: props.invalid || !!props.error,
  required: props.required,
  disabled: props.disabled,
}))

const maxLength = computed(() => {
  const raw = attrs.maxlength ?? attrs.maxLength
  const n = Number(raw)
  return raw != null && Number.isFinite(n) && n > 0 ? n : undefined
})
const counterId = `${useId()}-counter`

const box = ref<HTMLTextAreaElement | null>(null)
// Ctrl+Z that always works, a value set from outside included (see useTextHistory).
useTextHistory(box, { value: () => props.modelValue ?? "", enabled: () => !field.value.disabled && attrs.readonly === undefined })

// Measured rather than styled with `field-sizing: content`, which WebKit does
// not have: an app in a WebKitGTK window would keep a fixed box.
function fit() {
  const el = box.value
  if (!props.autosize || !el) return
  const style = nodeWindow(el).getComputedStyle(el)
  const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.4
  const borders = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
  const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
  el.style.height = "auto"
  const max = line * props.maxRows + padding + borders
  el.style.height = `${Math.min(el.scrollHeight + borders, max)}px`
  el.style.overflowY = el.scrollHeight + borders > max + 1 ? "auto" : "hidden"
}
watch(() => props.modelValue, () => nextTick(fit))
onMounted(fit)

defineExpose({ el: box, fit })

const ui = useUi<TextareaPart>(
  "textarea",
  () => ({
    control: mergeClass(
      props.autosize ? "w-full resize-none" : "w-full resize-y",
      "lp-entry rounded-control border bg-surface-soft px-3 py-2 text-sm text-ink outline-none transition-colors duration-[var(--duration-fast)] placeholder:text-muted focus:border-brand focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-55",
      field.value.invalid ? "border-danger focus:border-danger focus:ring-danger-soft" : "border-line",
    ),
    counter: "mt-1 flex justify-end",
  }),
  () => props.ui,
)

const textareaClass = computed(() => mergeClass(ui.value.control, hasField.value ? "" : (attrs.class as string)))

usePaletteControl({ label: () => props.label, disabled: () => field.value.disabled, invalid: () => field.value.invalid, editorProps: () => ({ label: undefined, hint: undefined, error: undefined }) })
</script>

<template>
  <FieldWrapper
    v-bind="fieldWrapperBinds(hasField, field, $props, attrs)"
  >
    <textarea
      ref="box"
      v-bind="textareaAttrs"
      :id="field.id"
      :value="modelValue"
      :placeholder="placeholder"
      :rows="rows ?? 4"
      :disabled="field.disabled"
      :required="field.required || undefined"
      :aria-invalid="field.invalid || undefined"
      :aria-describedby="mergeDescribedBy(attrs['aria-describedby'], field.describedBy, counter ? counterId : undefined)"
      :class="textareaClass"
      data-lp-textarea
      data-part="control"
      :style="hasField ? undefined : (attrs.style as never)"
      @input="$emit('update:modelValue', ($event.target as HTMLTextAreaElement).value); fit()"
    />
    <div v-if="counter" :class="ui.counter" data-part="counter">
      <CharCounter :id="counterId" :value="modelValue" :max="maxLength" />
    </div>
  </FieldWrapper>
</template>
