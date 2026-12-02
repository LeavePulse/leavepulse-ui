<script setup lang="ts">
import { useAttrs } from "vue"
import { mergeDescribedBy, useFieldBlur, type useFieldControl } from "../composables/useField"
import { mergeClass } from "../composables/useMergedClass"
import { pickerTone, type PickerFieldPart } from "./calendar"
import LpIcon from "./LpIcon.vue"
import LpPopover from "./LpPopover.vue"
import LpRollingText from "./LpRollingText.vue"

defineOptions({ inheritAttrs: false })
defineProps<{
  field: ReturnType<typeof useFieldControl>["value"]
  display: string
  placeholder: string
  icon: string
  clearable: boolean
  clearLabel: string
  presetsLabel: string
  presets: { label: string; disabled: boolean; selected: boolean; select: () => void }[]
  /** The picker's resolved part classes (pickerFieldUi plus its `ui`); `marker` names its `data-lp-*` attribute. */
  ui: Record<PickerFieldPart, string>
  marker: string
}>()
const open = defineModel<boolean>("open")
// `menu`: a right-click (or Shift+F10) on the field, for the picker's own menu, which it mounts in the `menu` slot.
const emit = defineEmits<{ clear: []; blur: [event: FocusEvent]; menu: [event: MouseEvent] }>()
const { partId, onFocusOut } = useFieldBlur((event) => emit("blur", event))
const attrs = useAttrs()
</script>

<template>
  <div v-bind="{ [`data-lp-${marker}`]: '' }" data-part="root" :data-lp-field-part="partId" @focusout="onFocusOut" :class="mergeClass(ui.root, attrs.class as string)" :style="attrs.style as never" @contextmenu="emit('menu', $event)">
    <LpPopover v-model:open="open" :data-lp-field-part="partId" @focusout="onFocusOut" align="start" :panel-class="ui.panel">
      <template #trigger>
        <button
          v-bind="{ ...attrs, class: undefined, style: undefined }"
          :id="field.id"
          type="button"
          :disabled="field.disabled"
          :aria-invalid="field.invalid || undefined"
          :aria-describedby="mergeDescribedBy(attrs['aria-describedby'], field.describedBy)"
          :class="[ui.trigger, pickerTone(field.invalid)]"
          data-part="trigger"
        >
          <LpIcon :name="icon" :size="16" :class="ui.icon" data-part="icon" />
          <LpRollingText :value="display || placeholder" align="start" :class="[ui.value, !display && 'text-muted']" data-part="value" />
          <span v-if="clearable" class="w-[15px] shrink-0" aria-hidden="true" />
          <LpIcon name="lucide:chevron-down" :size="15" :class="ui.chevron" data-part="chevron" />
        </button>
      </template>
      <div v-if="presets.length" role="group" :aria-label="presetsLabel" :class="ui.presets" data-part="presets">
        <button v-for="(preset, i) in presets" :key="`${i}:${preset.label}`" type="button" :disabled="preset.disabled" :aria-pressed="preset.selected" :class="ui.preset" data-part="preset" @click="preset.select">
          {{ preset.label }}
        </button>
      </div>
      <slot />
    </LpPopover>
    <button v-if="clearable" type="button" :aria-label="clearLabel" :class="ui.clear" data-part="clear" @click="$emit('clear')">
      <LpIcon name="lucide:x" :size="15" />
    </button>
    <slot name="menu" />
  </div>
</template>
