<script lang="ts">
// The root is DropdownMenuRoot, which renders nothing: the consumer's class and
// attributes go on the panel.
export default { inheritAttrs: false }

/** The menu's parts, for its `ui` prop, `lpConfig({ ui: { dropdownMenu } })` and `[data-part]` CSS. */
export type DropdownMenuPart = "panel" | "item"
</script>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref, useAttrs } from "vue"
import { useGivenClass } from "../composables/classMarks"
import { mergeClass } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useMenuPalette, type PaletteControlOptions } from "../composables/usePaletteCommands"
/*
 * A menu opened from a button (usually a row's "…"). Its items are the same
 * shape as LpContextMenu's and are drawn by the same renderer, so one array
 * serves both the right click and the button: submenus (`children`), tick-box
 * items (`checked`) and shortcut hints appear in either.
 */
import { hints } from "../composables/useHints"
import { HINT_SIGNALS } from "../composables/hintSignals"
import { DropdownMenuContent, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from "reka-ui"
import ContextMenuItems from "./ContextMenuItems.vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { holdEntrance, PANEL_FIT, POPOVER_PANEL } from "./dropdown"
import MenuScrollFade from "./MenuScrollFade.vue"
import PanelScrollbar from "./PanelScrollbar.vue"
import MenuTitle from "./MenuTitle.vue"
import { searchItems } from "./menuSearch"
import { MENU_LABELS, type MenuLabels } from "./menuItems"
import { useLabels } from "../composables/useLpConfig"
import { useOutsideGuard, usePortalTarget } from "../composables/useView"

/** A dropdown item: the context-menu item shape, kept under its old name. */
export type MenuItem = ContextMenuItemDef

const MenuSearch = defineAsyncComponent(() => import("./MenuSearch.vue"))

const props = withDefaults(defineProps<{
  palette?: PaletteControlOptions
  items: MenuItem[]
  /** A heading naming what the menu acts on; see LpContextMenu's `title`. */
  title?: string
  subtitle?: string
  titleIcon?: string
  titleImage?: string
  /**
   * The same items are also on a right click (a row's "…" next to its context
   * menu). Opening it then counts toward the hint system's right-click tip.
   */
  rightClickToo?: boolean
  /** Which side of the trigger the menu opens on; it flips when there is no room. */
  side?: "top" | "right" | "bottom" | "left"
  /** How it lines up with the trigger: its end (the default, for a row's "…"), centre or start. */
  align?: "start" | "center" | "end"
  sideOffset?: number
  /**
   * A search field at the top of the panel, its placeholder (or `true` for
   * the menu scope's "Search"): typing narrows the items by their labels and
   * `keywords`. For a menu too long to scan; an item's own `search` does the
   * same for its submenu.
   */
  search?: boolean | string
  /** Classes for the parts: panel, item. */
  ui?: UiOverrides<DropdownMenuPart>
}>(), { palette: undefined, side: "bottom", align: "end", sideOffset: 6 })

const ui = useUi<DropdownMenuPart>(
  "dropdownMenu",
  () => ({ panel: `${POPOVER_PANEL} ${PANEL_FIT} z-(--z-popover) min-w-44 p-1 outline-none`, item: "" }),
  () => props.ui,
)
/* The panel's classes, the instance's class over all: submenus open in the same panel. */
const attrs = useAttrs()
const givenClass = useGivenClass()
const PANEL = computed(() => mergeClass(ui.value.panel, givenClass()))
const panelAttrs = computed(() => {
  const { class: _class, ...rest } = attrs
  return rest
})
// reka names the menu after its trigger, and aria-labelledby beats aria-label:
// a `title` only names the menu with that link taken off. MenuTitle itself is
// hidden from assistive tech, so nothing is announced twice.

/* Whether the menu is open, for a host that keeps its own chrome up meanwhile (a player's controls). */
const emit = defineEmits<{ (e: "update:open", open: boolean): void }>()

const isOpen = ref(false)
const query = ref("")
const words = useLabels<MenuLabels>("menu", MENU_LABELS)
const shownItems = computed(() => (props.search ? searchItems(props.items, query.value) : props.items))
function opened(open: boolean) {
  isOpen.value = open
  if (!open) query.value = ""
  emit("update:open", open)
  if (open && props.rightClickToo) hints.use(HINT_SIGNALS.menuButton)
}

// Overlays open in the window this component renders in (an LpFrame's, inside one).
const portalTo = usePortalTarget()
// What happens in another document (the page around a frame, or a frame in
// the page) is not "outside" for this layer.
const guardOutside = useOutsideGuard()

useMenuPalette(props)
</script>

<template>
  <DropdownMenuRoot :open="isOpen" :modal="false" @update:open="opened">
    <!-- rightClickToo: a right click, Shift+F10 or the menu key on the trigger opens the same menu. -->
    <DropdownMenuTrigger as-child @contextmenu="rightClickToo && ($event.preventDefault(), opened(true))">
      <slot name="trigger" />
    </DropdownMenuTrigger>
    <DropdownMenuPortal :to="portalTo">
      <DropdownMenuContent
        :ref="(c) => holdEntrance((c as { $el?: Node } | null)?.$el)"
        @interact-outside="guardOutside"
        @escape-key-down="guardOutside"
        :collision-padding="8"
        :side="side"
        :side-offset="sideOffset"
        :align="align"
        :class="PANEL"
        data-lp-dropdown-menu
        data-part="panel"
        v-bind="{ ...panelAttrs, ...(title ? { 'aria-label': title, 'aria-labelledby': undefined } : {}) }"
      >
        <PanelScrollbar />
        <MenuScrollFade edge="start" />
        <MenuTitle v-if="title" :title="title" :subtitle="subtitle" :icon="titleIcon" :image="titleImage" />
        <!-- #header and #footer stand in the panel around the items: a search, an account line, a "Manage…" link. -->
        <slot name="header" />
        <MenuSearch v-if="search" v-model="query" :placeholder="typeof search === 'string' ? search : words.search" autofocus />
        <p v-if="search && !shownItems.length" class="px-2.5 py-1.5 text-sm text-muted" role="presentation" data-lp-menu-empty>{{ words.noMatches }}</p>
        <ContextMenuItems :items="shownItems" :panel="PANEL" kind="dropdown" :item-class="ui.item || undefined">
          <template v-if="$slots.item" #item="slotProps"><slot name="item" v-bind="slotProps" /></template>
        </ContextMenuItems>
        <slot name="footer" />
        <MenuScrollFade edge="end" />
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
