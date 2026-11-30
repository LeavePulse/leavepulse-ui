<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
import FieldWrapper from "./FieldWrapper.vue"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
import { RadioGroupIndicator, RadioGroupItem, RadioGroupRoot } from "reka-ui"
import { useId } from "vue"
import { useOwnField, mergeDescribedBy } from "../composables/useField"
import { useMergedAttrs } from "../composables/useMergedClass"
import LpIcon from "./LpIcon.vue"
import type { LpOptionBase } from "./options"

export interface RadioOption extends LpOptionBase<string> {
  label: string
}

// `options` renders rows of label, optional icon and a muted description line;
// a disabled option stays visible but cannot be picked. For anything richer
// (badges, custom layout) pass <LpRadio> children in the default slot instead —
// they share the same RadioGroupRoot, so selection still flows through v-model.
const props = withDefaults(defineProps<{ palette?: PaletteControlOptions; modelValue?: string; options?: RadioOption[]; disabled?: boolean
  /** A message under the group, as on LpInput: it marks it invalid and shows under it (what `form.field()` hands it). */
  error?: string
  /**
   * `cards` lays the options out as selectable cards (icon, title, description),
   * for a choice that deserves a look at each: a server type, a plan, a runtime.
   */
  variant?: "list" | "cards" }>(), { palette: undefined, variant: "list" })
defineEmits<{ (e: "update:modelValue", value: string): void }>()

const { field, wrapper, ownAttrs } = useOwnField(() => ({ error: props.error, disabled: props.disabled }))
const uid = useId()

// A radio group stacks with a fixed gap; a dense settings list needs it smaller, and a horizontal layout needs it gone.
const { class: rootClass, attrs: rest } = useMergedAttrs(
  () => (props.variant === "cards" ? "grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-2" : "flex flex-col gap-2"), () => ownAttrs())

usePaletteControl({ disabled: () => field.value.disabled })
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <RadioGroupRoot
    :model-value="modelValue"
    :disabled="field.disabled"
    :required="field.required"
    :aria-labelledby="field.labelId"
    :aria-invalid="field.invalid || undefined"
    :class="rootClass"
    v-bind="rest"
    :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
    @update:model-value="(v) => $emit('update:modelValue', v as string)"
  >
    <slot>
      <!-- With a description the radio lines up with the label's first line,
           not with the middle of the two. -->
      <label
        v-for="(opt, i) in options"
        :key="opt.value"
        class="group/radio inline-flex gap-2 text-sm text-ink"
        :class="[
          variant === 'cards'
            ? 'items-start rounded-card border p-3 transition-[border-color,background-color] duration-[var(--duration-fast)] has-[[data-state=checked]]:border-brand has-[[data-state=checked]]:bg-brand-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ' + (opt.disabled ? 'border-line' : 'border-line hover:border-line-strong')
            : '',
          opt.description || variant === 'cards' ? 'items-start' : 'items-center',
          opt.disabled ? 'cursor-not-allowed text-muted' : field.disabled ? 'cursor-not-allowed' : 'cursor-pointer',
        ]"
      >
        <RadioGroupItem
          :value="opt.value"
          :disabled="opt.disabled"
          :aria-describedby="opt.description ? `${uid}-${i}-desc` : undefined"
          :class="opt.description ? 'mt-px' : ''"
          class="lp-tap flex size-[18px] shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface-soft outline-none transition-[color,border-color,box-shadow,scale] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] not-data-[state=checked]:group-hover/radio:border-brand active:scale-90 motion-reduce:active:scale-100 focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:border-brand disabled:cursor-not-allowed disabled:opacity-55"
        >
          <RadioGroupIndicator
            class="flex data-[state=checked]:animate-[indicator-in_140ms_var(--ease-emphasized)]"
          >
            <span class="size-2 rounded-full bg-brand" />
          </RadioGroupIndicator>
        </RadioGroupItem>
        <LpIcon v-if="opt.icon" :name="opt.icon" :size="16" class="shrink-0 text-muted" :class="opt.description ? 'mt-0.5' : ''" />
        <span v-if="opt.description" class="flex min-w-0 flex-col">
          <span>{{ opt.label }}</span>
          <span :id="`${uid}-${i}-desc`" class="text-xs text-muted">{{ opt.description }}</span>
        </span>
        <template v-else>{{ opt.label }}</template>
      </label>
    </slot>
  </RadioGroupRoot>
  </FieldWrapper>
</template>
