<script lang="ts">
/** The keycaps' parts, for their `ui` prop, `lpConfig({ ui: { keys } })` and `[data-part]` CSS. */
export type KeysPart = "root" | "step" | "key" | "then" | "label"
</script>

<script setup lang="ts">
/*
 * A key combination drawn as keycaps: "Ctrl+K" is two caps, "G I" is G then
 * I. Written the way LpShortcutsDialog reads combos, and drawn the same way,
 * so a hint in a palette preview, a tooltip or a menu matches the reference.
 *
 *   <LpKeys combo="Ctrl+Shift+P" label="from anywhere" />
 *
 * On an Apple keyboard Ctrl and Alt read as the symbols printed on its keys.
 */
import { computed } from "vue"
import { useUi, type UiOverrides } from "../composables/useUi"
import { appleModifierLabel, useAppleKeyboard } from "../composables/useHotkeys"
import { useLabels } from "../composables/useLpConfig"
import { comboSteps } from "./keys"
import type { ShortcutsLabels } from "./LpShortcutsDialog.vue"

const props = withDefaults(
  defineProps<{
    /** "Ctrl+K", "Ctrl++", or a sequence "G I". Or keys already split. */
    combo: string | string[]
    /** Text after the caps, e.g. what the keys do. */
    label?: string
    size?: "sm" | "md"
    /** Classes for the parts: root, step (one chord), key (a keycap), then (the word between steps), label (the text after). */
    ui?: UiOverrides<KeysPart>
  }>(),
  { size: "md" },
)

const ui = useUi<KeysPart>(
  "keys",
  () => ({ root: "lp-keys", step: "lp-keys__step", key: "", then: "lp-keys__then", label: "lp-keys__label" }),
  () => props.ui,
)

const text = useLabels<Pick<ShortcutsLabels, "then">>("shortcuts", { then: "then" })
const apple = useAppleKeyboard()

const steps = computed(() => (Array.isArray(props.combo) ? [props.combo] : comboSteps(props.combo)))
</script>

<template>
  <span :class="[ui.root, `lp-keys--${size}`]" data-part="root" data-lp-keys>
    <template v-for="(step, stepIndex) in steps" :key="stepIndex">
      <span v-if="stepIndex" :class="ui.then" data-part="then">{{ text.then }}</span>
      <!-- A chord never splits: squeezed, the keys wrap between steps, not
           between Ctrl and K. -->
      <span :class="ui.step" data-part="step">
        <kbd :class="ui.key || undefined" data-part="key" v-for="(key, index) in step" :key="`${key}-${index}`">{{ appleModifierLabel(key.trim(), apple) }}</kbd>
      </span>
    </template>
    <span v-if="label || $slots.default" :class="ui.label" data-part="label"><slot>{{ label }}</slot></span>
  </span>
</template>

<style scoped>
/* In the components layer, so an app's utilities on the keys (hidden, max-sm:hidden, a colour) win as they do on any kit component. */
@layer components {
.lp-keys {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px;
  color: var(--color-muted);
}
.lp-keys__step {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.lp-keys__then {
  padding: 0 2px;
  font-size: 0.68rem;
}
.lp-keys__label {
  margin-left: 5px;
  font-size: 0.75rem;
}
kbd {
  display: inline-flex;
  min-width: 20px;
  align-items: center;
  justify-content: center;
  padding: 2px 6px;
  border: 1px solid var(--color-line-strong);
  border-bottom-width: 2px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--color-ink) 6%, transparent);
  color: var(--color-muted-strong);
  font-family: inherit;
  font-size: 0.7rem;
  line-height: 1.5;
}
.lp-keys--sm kbd {
  min-width: 16px;
  padding: 0 4px;
  font-size: 0.65rem;
}
}
</style>
