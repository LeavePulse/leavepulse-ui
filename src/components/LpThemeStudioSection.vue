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
 *
 * A row the app adds can have a right-click menu of its own: `reset` gives it
 * "Reset to default", `value` a Copy. With neither (nor `menuItems`) the
 * right-click goes on to the studio around it, whose menu knows its own rows.
 */
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    label: string
    inline?: boolean
    /** Classes for the row's parts: root (the row), label (its caption). */
    ui?: UiOverrides<ThemeStudioSectionPart>
    /** The row's setting as text, for the menu's Copy. */
    value?: string
    /** Puts the row's setting back: the menu's "Reset to default". */
    reset?: () => void
    /** The setting is at its default: the menu's Reset is off. */
    atDefault?: boolean
    /** The right-click menu (also Shift+F10 / the menu key). False leaves the browser's own menu. */
    menu?: boolean
    /** The app's own items, below the row's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { menu: true },
)

function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  return [
    ...(props.reset ? [m.resetItem(props.reset, props.atDefault)] : []),
    ...(props.value !== undefined ? [m.copyItem(props.value)] : []),
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu && (!!props.reset || props.value !== undefined || !!props.menuItems?.length)) ? target : null
  },
  (m) => ({ title: props.label, items: joinMenus(menuFor(m), props.menuItems) }),
)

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
  <div :class="ui.root" data-lp-theme-studio-section data-part="root" @contextmenu="menuHost.onContextMenu">
    <span :class="ui.label" data-part="label">{{ label }}</span>
    <slot />
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </div>
</template>
