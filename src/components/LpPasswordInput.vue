<script lang="ts">
export default { inheritAttrs: false }

/** The password field's own parts, for its `ui` prop, `lpConfig({ ui: { passwordInput } })` and `[data-part]` CSS; the field itself is LpInput's. */
export type PasswordInputPart = "toggle"

export interface PasswordInputLabels extends Record<string, string> {
  show: string
  hide: string
}
</script>

<script setup lang="ts">
import { suppressPaletteDiscovery } from "../composables/usePaletteCommands"
// Password field = LpInput + a show/hide toggle in its trailing slot.
// No duplicated field styling — the shell lives in LpInput.
// LpSecretField's input form is this same field: it drives `visible` (to hide
// again on a timer) and puts its copy button in `actions`.
import { computed, ref } from "vue"
import { useFieldControl } from "../composables/useField"
import { useLabels } from "../composables/useLpConfig"
import LpInput from "./LpInput.vue"
import RevealToggle from "./RevealToggle.vue"
import { joinMenus } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(defineProps<{
  modelValue?: string
  placeholder?: string
  invalid?: boolean
  disabled?: boolean
  /** Offer the show/hide button. When false, the field stays masked. */
  revealable?: boolean
  // Field wrapping mirrors LpInput: passing any of these wraps the control in
  // LpFormField, so a password field labels itself like every other field.
  label?: string
  hint?: string
  error?: string
  required?: boolean
  /** Control height, as on LpInput. */
  size?: "sm" | "md" | "lg"
  labels?: Partial<PasswordInputLabels>
  /** Class overrides per part: toggle (the show/hide button). The box, input and slots are LpInput's, styled through `class`. */
  ui?: UiOverrides<PasswordInputPart>
  /**
   * Offer Cut and Copy in the right-click menu. Off by default, as the
   * browser's own menu has them off for a password: the menu offers Show /
   * Hide instead. The rest of the menu is LpInput's (`menu`, `defaultValue`).
   */
  copyable?: boolean
  /** The kit's right-click menu (also Shift+F10 / the menu key); false leaves the browser's own. */
  menu?: boolean
  /** The app's own items in the right-click menu, below the field's. */
  menuItems?: ContextMenuItemDef[]
}>(), { revealable: true, ui: undefined, menu: true })
defineEmits<{ (e: "update:modelValue", value: string): void }>()
/** Whether the text shows; bind it to reveal or hide from outside. */
const visible = defineModel<boolean>("visible", { default: false })
const field = useFieldControl(() => ({ wrapped: false, disabled: props.disabled }))

const text = useLabels<PasswordInputLabels>(
  "passwordInput",
  { show: "Show password", hide: "Hide password" },
  () => props.labels,
)
// Show / Hide in the right-click menu, as the eye button does.
const menuList = computed(() =>
  joinMenus(
    props.revealable
      ? [{ label: visible.value ? text.value.hide : text.value.show, icon: visible.value ? "lucide:eye-off" : "lucide:eye", disabled: field.value.disabled, onSelect: () => (visible.value = !visible.value) }]
      : [],
    props.menuItems,
  ),
)
const inner = ref<InstanceType<typeof LpInput> | null>(null)
defineExpose({
  focus: (options?: FocusOptions) => inner.value?.focus(options),
  blur: () => inner.value?.blur(),
  select: () => inner.value?.select(),
})

const ui = useUi<PasswordInputPart>("passwordInput", () => ({ toggle: "size-auto rounded-inner p-1 hover:bg-transparent" }), () => props.ui)

suppressPaletteDiscovery()
</script>

<template>
  <LpInput
    ref="inner"
    v-bind="$attrs"
    :model-value="modelValue"
    :type="revealable && visible ? 'text' : 'password'"
    :placeholder="placeholder"
    :invalid="invalid"
    :disabled="field.disabled"
    :label="label"
    :hint="hint"
    :error="error"
    :required="required"
    :size="size"
    :menu="menu"
    :menu-copy="copyable"
    :menu-items="menuList"
    @update:model-value="(v) => $emit('update:modelValue', v)"
  >
    <template v-if="$slots.leading" #leading><slot name="leading" /></template>
    <template #trailing>
      <slot name="actions" />
      <!-- Sized to the icon with a hair of padding, as the field's other
           trailing controls are, rather than to a full square button. -->
      <RevealToggle
        v-if="revealable"
        v-model="visible"
        :icon-size="size === 'sm' ? 14 : 16"
        :show-label="text.show"
        :hide-label="text.hide"
        :disabled="field.disabled"
        :class="ui.toggle"
        data-part="toggle"
      />
    </template>
  </LpInput>
</template>
