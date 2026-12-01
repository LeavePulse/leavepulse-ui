<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The button group's parts, for its `ui` prop, `lpConfig({ ui: { buttonGroup } })` and `[data-part]` CSS. */
export type ButtonGroupPart = "root"
</script>

<script setup lang="ts">
/*
 * Buttons joined into one control: Start · Stop · Restart, a split button
 * (LpSplitButton), a field with its button. Inner corners square off, the
 * borders overlap so there is one line between neighbours, and the focused
 * one rises above the others so its ring is whole.
 *
 *   <LpButtonGroup aria-label="Power">
 *     <LpButton variant="outline">Start</LpButton>
 *     <LpButton variant="outline">Stop</LpButton>
 *   </LpButtonGroup>
 *
 * `orientation="vertical"` stacks them. A group to a screen reader: name it.
 */
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    orientation?: "horizontal" | "vertical"
    /** Classes for the parts: root (the group, which also squares and overlaps its children). */
    ui?: UiOverrides<ButtonGroupPart>
  }>(),
  { orientation: "horizontal" },
)

const ui = useUi<ButtonGroupPart>(
  "buttonGroup",
  () => ({
    root:
      props.orientation === "vertical"
        ? "inline-flex flex-col [&>*]:rounded-none [&>*:first-child]:rounded-t-control [&>*:last-child]:rounded-b-control [&>*+*]:-mt-px [&>*:focus-visible]:z-[1] [&>*:hover]:z-[1]"
        : "inline-flex [&>*]:rounded-none [&>*:first-child]:rounded-s-control [&>*:last-child]:rounded-e-control [&>*+*]:-ms-px [&>*:focus-visible]:z-[1] [&>*:hover]:z-[1]",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div role="group" data-part="root" v-bind="rest" :class="rootClass" data-lp-button-group :data-orientation="orientation">
    <slot />
  </div>
</template>
