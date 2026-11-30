<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }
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
import { CheckboxIndicator, CheckboxRoot } from "reka-ui"
import { computed, useId } from "vue"
import { useLabels } from "../composables/useLpConfig"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { mergeDescribedBy, useOwnField } from "../composables/useField"
import { useMergedAttrs } from "../composables/useMergedClass"
import FieldWrapper from "./FieldWrapper.vue"
import LpIcon from "./LpIcon.vue"
import type { LpOptionBase } from "./options"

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
    variant?: "list" | "cards"
    orientation?: "vertical" | "horizontal"
    labels?: Partial<CheckboxGroupLabels>
  }>(),
  { variant: "list", orientation: "vertical" },
)
const model = defineModel<string[]>({ default: () => [] })

const { field, wrapper, ownAttrs } = useOwnField(() => ({ error: props.error, disabled: props.disabled }))
const uid = useId()

const labels = useLabels<CheckboxGroupLabels>("checkboxGroup", { selectAll: "Select all", clear: "Clear" }, () => props.labels)
const pickable = computed(() => props.options.filter((o) => !o.disabled).map((o) => o.value))
const menu = computed<ContextMenuItemDef[]>(() =>
  props.disabled
    ? []
    : [
        { label: labels.value.selectAll, icon: "lucide:check-check", disabled: pickable.value.every((v) => model.value.includes(v)), onSelect: () => (model.value = props.options.map((o) => o.value).filter((v) => pickable.value.includes(v) || model.value.includes(v))) },
        { label: labels.value.clear, icon: "lucide:x", disabled: !model.value.length, onSelect: () => (model.value = props.options.filter((o) => o.disabled && model.value.includes(o.value)).map((o) => o.value)) },
      ],
)

function toggle(value: string, on: boolean) {
  const set = new Set(model.value)
  if (on) set.add(value)
  else set.delete(value)
  model.value = props.options.map((o) => o.value).filter((v) => set.has(v))
}

const { class: rootClass, attrs: rest } = useMergedAttrs(
  () =>
    props.variant === "cards"
      ? "grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-2"
      : props.orientation === "horizontal"
        ? "flex flex-wrap gap-x-5 gap-y-2"
        : "flex flex-col gap-2",
  () => ownAttrs(),
)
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
    >
      <label
        v-for="(opt, i) in options"
        :key="opt.value"
        class="group/check inline-flex gap-2 text-sm text-ink"
        :class="[
          variant === 'cards'
            ? 'rounded-card border border-line p-3 transition-[border-color,background-color] duration-[var(--duration-fast)] has-[[data-state=checked]]:border-brand has-[[data-state=checked]]:bg-brand-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring hover:border-line-strong'
            : '',
          opt.description || variant === 'cards' ? 'items-start' : 'items-center',
          opt.disabled ? 'cursor-not-allowed text-muted' : field.disabled ? 'cursor-not-allowed' : 'cursor-pointer',
        ]"
      >
        <CheckboxRoot
          :model-value="model.includes(opt.value)"
          :disabled="opt.disabled || field.disabled"
          :aria-describedby="opt.description ? `${uid}-${i}-desc` : undefined"
          class="lp-tap flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border border-line-strong bg-surface-soft text-ink-inverse outline-none transition-[background-color,border-color,scale] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] active:scale-90 focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:border-brand data-[state=checked]:bg-brand disabled:cursor-not-allowed disabled:opacity-55 motion-reduce:active:scale-100"
          :class="opt.description || variant === 'cards' ? 'mt-px' : ''"
          @update:model-value="(on) => toggle(opt.value, on === true)"
        >
          <CheckboxIndicator class="flex data-[state=checked]:animate-[indicator-in_140ms_var(--ease-emphasized)]">
            <LpIcon name="lucide:check" :size="12" />
          </CheckboxIndicator>
        </CheckboxRoot>
        <LpIcon v-if="opt.icon" :name="opt.icon" :size="16" class="shrink-0 text-muted" :class="opt.description || variant === 'cards' ? 'mt-0.5' : ''" />
        <span v-if="opt.description" class="flex min-w-0 flex-col">
          <span :class="variant === 'cards' ? 'font-medium' : ''">{{ opt.label }}</span>
          <span :id="`${uid}-${i}-desc`" class="text-xs text-muted">{{ opt.description }}</span>
        </span>
        <template v-else>{{ opt.label }}</template>
      </label>
    </div>
    </LpContextMenu>
  </FieldWrapper>
</template>
