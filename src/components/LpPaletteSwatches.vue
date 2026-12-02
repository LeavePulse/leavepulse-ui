<script lang="ts">
/** The swatch strip's parts, for its `ui` prop, `lpConfig({ ui: { paletteSwatches } })` and `[data-part]` CSS. */
export type PaletteSwatchesPart = "root" | "swatch"
</script>

<script setup lang="ts">
/*
 * A theme's colours as a strip of swatches on its own surface, for a palette
 * preview of a theme picker: the row says the name, this shows what picking
 * it would look like. Any CSS colour works.
 *
 *   <LpPaletteSwatches
 *     :background="theme.colors.surface"
 *     :colors="[theme.colors.ink, theme.colors.brand, theme.colors.accent]"
 *   />
 *
 * A swatch that changes (the same row after a keepOpen pick) eases to its
 * new colour.
 */
import { useUi, type UiOverrides } from "../composables/useUi"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

const props = withDefaults(defineProps<{
  colors: string[]
  /** The surface the swatches sit on, usually the theme's own. */
  background?: string
  /** Accessible name of the strip, e.g. the theme's name. */
  label?: string
  /** Classes for the strip's parts: root (the surface), swatch (one colour). */
  ui?: UiOverrides<PaletteSwatchesPart>
  /** Right-click menu: Copy colour (the swatch under the pointer), Copy all, then `menuItems`. Default on; false leaves the browser's own. */
  menu?: boolean
  /** The app's actions, below the copies. Given, the strip is also a Tab stop, so Shift+F10 reaches them. */
  menuItems?: ContextMenuItemDef[]
}>(), { menu: true })

const { host, tabindex, mark, ring } = useReadingMenu<number>({
  yields: false,
  menu: () => props.menu,
  menuItems: () => props.menuItems,
  title: () => props.label,
  context: (event) => Number((event.target as Element | null)?.closest?.("[data-swatch]")?.getAttribute("data-swatch") ?? -1),
  items: (b, i) => [
    ...(props.colors[i] ? [{ ...b.copyItem(props.colors[i]!, b.labels.value.copyColour), icon: "lucide:palette", swatch: props.colors[i] }] : []),
    b.copyItem(props.colors.join(", "), b.labels.value.copyAll),
  ],
})

const ui = useUi<PaletteSwatchesPart>("paletteSwatches", () => ({ root: "lp-palette-swatches", swatch: "" }), () => props.ui)
</script>

<template>
  <div
    :class="[ui.root, ring]"
    :tabindex="tabindex"
    :data-lp-menu-host="mark"
    data-part="root"
    data-lp-palette-swatches
    role="img"
    :aria-label="label"
    :style="{ background, gridTemplateColumns: `repeat(${Math.max(colors.length, 1)}, minmax(0, 1fr))` }"
    @contextmenu="host.onContextMenu"
  >
    <span v-for="(color, index) in colors" :key="index" :class="ui.swatch || undefined" data-part="swatch" :data-swatch="index" :title="color" :style="{ background: color }" />
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </div>
</template>

<style scoped>
.lp-palette-swatches {
  display: grid;
  gap: 0.4rem;
  padding: 0.7rem;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-card);
  transition: background-color var(--duration-medium, 240ms) ease;
}
.lp-palette-swatches span {
  height: 2rem;
  border-radius: var(--radius-control);
  box-shadow: inset 0 0 0 1px rgb(128 128 128 / 0.25);
  transition: background-color var(--duration-medium, 240ms) ease;
}
@media (prefers-reduced-motion: reduce) {
  .lp-palette-swatches,
  .lp-palette-swatches span {
    transition: none;
  }
}
</style>
