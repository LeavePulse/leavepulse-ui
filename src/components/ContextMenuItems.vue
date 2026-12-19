<script setup lang="ts">
/*
 * The rows of a menu panel, rendering itself for every submenu so `children`
 * nests to any depth. Internal: not exported.
 *
 * One renderer for both menus. LpContextMenu (right click) and LpDropdownMenu
 * (the "…" button) take the same items, and a row often offers both, so the
 * two must draw the same array the same way. While the dropdown had a renderer
 * of its own, the "…" menu silently dropped the submenus, ticks and shortcuts
 * the right-click menu showed. reka gives each menu its own primitives (each
 * reads its own root's context), so `kind` picks the family and the markup
 * stays shared.
 */
import {
  ContextMenuCheckboxItem,
  ContextMenuItem,
  ContextMenuPortal,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "reka-ui"
import { computed, defineAsyncComponent, reactive, useId } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useOutsideGuard, usePortalTarget } from "../composables/useView"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import MenuShortcut from "./MenuShortcut.vue"
import { MENU_LABELS, type MenuLabels } from "./menuItems"
import { searchItems } from "./menuSearch"
import PanelScrollbar from "./PanelScrollbar.vue"
import { TOUCH_ROW } from "./dropdown"

const MenuSearch = defineAsyncComponent(() => import("./MenuSearch.vue"))

defineOptions({ name: "ContextMenuItems" })

const props = withDefaults(
  defineProps<{
    items: ContextMenuItemDef[]
    panel: string
    /** Which reka menu family the rows belong to. */
    kind?: "context" | "dropdown"
    /** The menu's `ui.item`, merged over each row's own. */
    itemClass?: string
  }>(),
  { kind: "context" },
)

defineSlots<{
  /** A plain row's content, passed down into submenus. */
  item?: (props: { item: ContextMenuItemDef }) => unknown
}>()

const PRIMITIVES = {
  context: {
    Item: ContextMenuItem,
    CheckboxItem: ContextMenuCheckboxItem,
    Separator: ContextMenuSeparator,
    Sub: ContextMenuSub,
    SubTrigger: ContextMenuSubTrigger,
    SubContent: ContextMenuSubContent,
    Portal: ContextMenuPortal,
  },
  dropdown: {
    Item: DropdownMenuItem,
    CheckboxItem: DropdownMenuCheckboxItem,
    Separator: DropdownMenuSeparator,
    Sub: DropdownMenuSub,
    SubTrigger: DropdownMenuSubTrigger,
    SubContent: DropdownMenuSubContent,
    Portal: DropdownMenuPortal,
  },
} as const

const P = computed(() => PRIMITIVES[props.kind])
// Ids for the reasons under disabled items, which describe them.
const uid = useId()
const portalTo = usePortalTarget()
const guardOutside = useOutsideGuard()

/* What is typed in each searchable submenu, by the item's place; cleared as it closes. */
const queries = reactive<Record<number, string>>({})
const words = useLabels<MenuLabels>("menu", MENU_LABELS)
const searchLabel = (item: ContextMenuItemDef) => (typeof item.search === "string" ? item.search : words.value.search)
const childrenOf = (item: ContextMenuItemDef, i: number) => (item.search ? searchItems(item.children ?? [], queries[i] ?? "") : (item.children ?? []))
function subOpened(i: number, open: boolean) {
  if (!open) delete queries[i]
}

const ITEM =
  "group/item flex cursor-pointer select-none items-center gap-2 rounded-inner px-2.5 py-1.5 text-sm outline-none lp-state data-[disabled]:pointer-events-none data-[disabled]:opacity-45 data-[highlighted]:bg-brand-soft " + TOUCH_ROW
const ICON =
  "transition-transform duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] group-data-[highlighted]/item:translate-x-0.5"
const SWATCH = `size-[15px] shrink-0 rounded-full ring-1 ring-inset ring-ink/20 ${ICON}`
</script>

<template>
  <template v-for="(item, i) in items" :key="i">
    <component :is="P.Separator" v-if="item.separatorBefore" class="my-1 h-px bg-line" />

    <component :is="P.Sub" v-if="item.children?.length" @update:open="(open: boolean) => subOpened(i, open)">
      <component
        :is="P.SubTrigger"
        :class="[ITEM, 'justify-between text-ink data-[highlighted]:text-brand data-[state=open]:bg-brand-soft data-[state=open]:text-brand', itemClass]"
        data-part="item"
        :disabled="item.disabled"
      >
        <span class="flex items-center gap-2">
          <LpIcon v-if="item.icon" :name="item.icon" :size="15" :class="ICON" />
          {{ item.label }}
        </span>
        <LpIcon name="lucide:chevron-right" :size="14" class="text-muted" />
      </component>
      <component :is="P.Portal" :to="portalTo">
        <component :is="P.SubContent" @interact-outside="guardOutside" @focus-outside="guardOutside" @escape-key-down="guardOutside" :collision-padding="8" :class="panel" :side-offset="2" :align-offset="-4">
          <PanelScrollbar />
          <MenuSearch v-if="item.search" v-model="queries[i]" :placeholder="searchLabel(item)" autofocus />
          <ContextMenuItems :items="childrenOf(item, i)" :panel="panel" :kind="kind" :item-class="itemClass">
            <template v-if="$slots.item" #item="slotProps"><slot name="item" v-bind="slotProps" /></template>
          </ContextMenuItems>
          <p v-if="item.search && !childrenOf(item, i).length" class="px-2.5 py-1.5 text-sm text-muted" role="presentation" data-lp-menu-empty>{{ words.noMatches }}</p>
        </component>
      </component>
    </component>

    <!-- Tick-box item: a real checkbox item, so assistive tech hears its state.
         `@select.prevent` keeps the menu open, since these come in lists where
         several are set in one visit. The tick occupies a fixed slot so
         unticked rows stay aligned with ticked ones. -->
    <component
      :is="P.CheckboxItem"
      v-else-if="item.checked !== undefined"
      :model-value="item.checked"
      :class="[ITEM, 'justify-between text-ink data-[highlighted]:text-brand', itemClass]"
      data-part="item"
      :disabled="item.disabled"
      @select.prevent="item.onSelect?.()"
    >
      <span class="flex items-center gap-2">
        <LpIcon
          :name="item.checked ? 'lucide:check' : 'lucide:minus'"
          :size="15"
          :class="[ICON, item.checked ? '' : 'opacity-25']"
        />
        {{ item.label }}
      </span>
      <MenuShortcut v-if="item.shortcut" :combo="item.shortcut" />
    </component>

    <!-- One choice among its neighbours: a plain item that closes the menu,
         told to assistive tech as a radio item with its state. -->
    <component
      :is="P.Item"
      v-else-if="item.selected !== undefined"
      role="menuitemradio"
      :aria-checked="item.selected"
      :class="[ITEM, 'justify-between text-ink data-[highlighted]:text-brand', itemClass]"
      data-part="item"
      :disabled="item.disabled"
      @select="item.onSelect?.()"
    >
      <span class="flex items-center gap-2">
        <span v-if="item.swatch && !item.selected" :class="SWATCH" :style="{ background: item.swatch }" />
        <LpIcon
          v-else
          :name="item.selected ? 'lucide:check' : (item.icon ?? 'lucide:minus')"
          :size="15"
          :class="[ICON, item.selected || item.icon ? '' : 'opacity-25']"
        />
        <span :style="item.labelStyle">{{ item.label }}</span>
      </span>
      <MenuShortcut v-if="item.shortcut" :combo="item.shortcut" />
    </component>

    <component
      :is="P.Item"
      v-else
      :class="[
        ITEM,
        'justify-between',
        item.danger ? 'text-danger data-[highlighted]:bg-danger-soft data-[highlighted]:text-danger' : 'text-ink data-[highlighted]:text-brand',
        item.disabledReason && 'data-[disabled]:opacity-100',
        itemClass,
      ]"
      data-part="item"
      :disabled="item.disabled || !!item.disabledReason"
      :aria-describedby="item.disabledReason ? `${uid}-why-${i}` : undefined"
      @select="item.onSelect?.()"
    >
      <!-- #item draws a plain row's content; the row (its role, keys, select) stays the menu's. -->
      <slot name="item" :item="item">
      <!-- With a reason, the label dims and the reason under it stays readable. -->
      <span v-if="item.disabledReason" class="flex min-w-0 flex-col">
        <span class="flex items-center gap-2 opacity-45">
          <LpIcon v-if="item.icon" :name="item.icon" :size="15" />
          <span :style="item.labelStyle">{{ item.label }}</span>
        </span>
        <span :id="`${uid}-why-${i}`" class="text-xs text-muted" :class="item.icon && 'ps-[23px]'" data-part="reason">{{ item.disabledReason }}</span>
      </span>
      <span v-else class="flex items-center gap-2">
        <span v-if="item.swatch" :class="SWATCH" :style="{ background: item.swatch }" />
        <LpIcon v-else-if="item.icon" :name="item.icon" :size="15" :class="ICON" />
        <span :style="item.labelStyle">{{ item.label }}</span>
      </span>
      <MenuShortcut v-if="item.shortcut" :combo="item.shortcut" />
      </slot>
    </component>
  </template>
</template>
