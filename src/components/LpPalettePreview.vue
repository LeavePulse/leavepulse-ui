<script lang="ts">
/** The preview body's parts, for its `ui` prop, `lpConfig({ ui: { palettePreview } })` and `[data-part]` CSS. */
export type PalettePreviewPart = "root"
</script>

<script setup lang="ts">
/*
 * The body of LpCommandPalette's `#preview` slot. It spaces the blocks inside
 * it (LpPaletteHeader, LpPaletteFacts, LpPaletteStats, LpKeys, anything of the
 * app's own) and brings them in one after another, the way the palette's own
 * pane brings in paragraphs. Every app that filled the slot wrote this same
 * wrapper with the same stagger; it is one element here.
 *
 *   <template #preview="{ command, highlight }">
 *     <LpPalettePreview>
 *       <LpPaletteHeader :eyebrow="command.group" :title="highlight(command.label)" />
 *       <LpPaletteFacts :items="rows" />
 *     </LpPalettePreview>
 *   </template>
 *
 * The pane remounts its body for every highlighted row, so the entrance plays
 * per row; reduced motion shows the blocks at once.
 */
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    /** Space between blocks. */
    gap?: "sm" | "md" | "lg"
    /** Classes for the preview's parts: root (the column the blocks stack in). */
    ui?: UiOverrides<PalettePreviewPart>
  }>(),
  { gap: "md" },
)

const ui = useUi<PalettePreviewPart>("palettePreview", () => ({ root: "lp-palette-preview" }), () => props.ui)
</script>

<template>
  <div :class="[ui.root, `lp-palette-preview--${gap}`]" data-part="root" data-lp-palette-preview>
    <slot />
  </div>
</template>

<style>
.lp-palette-preview {
  display: flex;
  min-width: 0;
  flex-direction: column;
  color: var(--color-ink);
}
.lp-palette-preview--sm {
  gap: 0.6rem;
}
.lp-palette-preview--md {
  gap: 0.9rem;
}
.lp-palette-preview--lg {
  gap: 1.25rem;
}
.lp-palette-preview > * {
  min-width: 0;
  --rise: 4px;
  animation: rise-in 260ms var(--ease-emphasized, ease-out) both;
}
.lp-palette-preview > :nth-child(2) {
  animation-delay: 40ms;
}
.lp-palette-preview > :nth-child(3) {
  animation-delay: 80ms;
}
.lp-palette-preview > :nth-child(4) {
  animation-delay: 120ms;
}
.lp-palette-preview > :nth-child(n + 5) {
  animation-delay: 160ms;
}
@media (prefers-reduced-motion: reduce) {
  .lp-palette-preview > * {
    animation: none;
  }
}
</style>
