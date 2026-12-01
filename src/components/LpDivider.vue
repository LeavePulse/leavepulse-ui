<script lang="ts">
/** The divider's parts, for its `ui` prop, `lpConfig({ ui: { divider } })` and `[data-part]` CSS. */
export type DividerPart = "root" | "line" | "label"
</script>

<script setup lang="ts">
// Horizontal/vertical rule, optionally with a centered label.
import { useUi, type UiOverrides } from "../composables/useUi"

const props = defineProps<{
  vertical?: boolean
  label?: string
  /** Classes for the parts: root (the rule, or the row around a labelled one), line (each hairline beside the label), label. */
  ui?: UiOverrides<DividerPart>
}>()
const ui = useUi<DividerPart>(
  "divider",
  () => ({
    root: props.vertical ? "mx-1 w-px shrink-0 self-stretch bg-line" : "flex items-center gap-3",
    line: "h-px flex-1 bg-line",
    label: "text-xs text-muted",
  }),
  () => props.ui,
)
</script>

<template>
  <div
    v-if="vertical"
    :class="ui.root"
    role="separator"
    data-lp-divider
    data-part="root"
    aria-orientation="vertical"
  />
  <div v-else :class="ui.root" role="separator" data-lp-divider data-part="root">
    <span :class="ui.line" data-part="line" />
    <span v-if="label || $slots.default" :class="ui.label" data-part="label">
      <slot>{{ label }}</slot>
    </span>
    <span v-if="label || $slots.default" :class="ui.line" data-part="line" />
  </div>
</template>
