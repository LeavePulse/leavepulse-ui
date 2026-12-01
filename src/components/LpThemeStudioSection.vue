<script lang="ts">
/** The theme studio row's parts, for its `ui` prop, `lpConfig({ ui: { themeStudioSection } })` and `[data-part]` CSS. */
export type ThemeStudioSectionPart = "root" | "label"
</script>

<script setup lang="ts">
/*
 * One row of LpThemeStudio: a label and its controls. The studio builds its
 * own rows with it, and an app adding its own (a font, a density of its own,
 * a layout switch) through the studio's slots uses it too, so the added row
 * reads as part of the panel.
 *
 * `inline` puts a single control beside its label, as a settings row does: a
 * three-way switch under a label of its own read as three loose rows of
 * buttons, and on a wide page it sat in the corner of an empty stripe.
 */
import { useUi, type UiOverrides } from "../composables/useUi"

const props = defineProps<{
  label: string
  inline?: boolean
  /** Classes for the row's parts: root (the row), label (its caption). */
  ui?: UiOverrides<ThemeStudioSectionPart>
}>()

const ui = useUi<ThemeStudioSectionPart>(
  "themeStudioSection",
  () => ({
    root: props.inline ? "flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-1.5" : "flex flex-col gap-2",
    label: "text-xs font-medium text-muted-strong",
  }),
  () => props.ui,
)
</script>

<template>
  <div :class="ui.root" data-lp-theme-studio-section data-part="root">
    <span :class="ui.label" data-part="label">{{ label }}</span>
    <slot />
  </div>
</template>
