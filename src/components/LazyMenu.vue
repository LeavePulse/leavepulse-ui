<script setup lang="ts">
/*
 * A component's right-click menu, mounted on its first right-click (see
 * useMenuHost): the items its `build` makes from the shared builders, in an
 * LpContextMenu whose trigger is a hidden anchor. The component hands each
 * right-click to the anchor, at the pointer, so the menu opens where it was
 * asked for, headed by the name of what was hit when `build` gives one.
 */
import { computed, ref } from "vue"
import { isHTMLElement } from "../composables/realm"
import type { UiOverrides } from "../composables/useUi"
import { useMenuItems, type UseMenuItems } from "./menuItems"
import LpContextMenu, { type ContextMenuPart } from "./LpContextMenu.vue"
import { resolveRowMenu, type TableRowMenuResult } from "./tableRowMenu"

const props = defineProps<{
  build: (items: UseMenuItems) => TableRowMenuResult | null | undefined
  touch?: boolean
  ui?: UiOverrides<ContextMenuPart>
}>()
const emit = defineEmits<{ ready: [anchor: Element] }>()

const items = useMenuItems()
const menu = computed(() => resolveRowMenu(props.build(items)))
const anchor = ref<HTMLElement | null>(null)
// The anchor through a function ref, as FieldMenu: a string ref on reka's
// as-child trigger was not always written back, and the menu never said ready.
let told = false
function setAnchor(el: unknown) {
  if (!(el instanceof Object) || !("isConnected" in el)) return
  anchor.value = el as HTMLElement
  if (told) return
  told = true
  emit("ready", el as Element)
}

// Where focus was when the menu opened (Shift+F10 on a focused reading): the anchor is hidden and takes none
// back on close, so that element gets it instead of the page.
let returnTo: HTMLElement | null = null
function onOpen(open: boolean) {
  const doc = anchor.value?.ownerDocument
  if (!doc) return
  if (open) {
    const active = doc.activeElement
    returnTo = isHTMLElement(active) && active !== doc.body ? active : null
    return
  }
  const to = returnTo
  returnTo = null
  // After reka's own close focus, which aims at the hidden anchor and lands nowhere.
  if (to) setTimeout(() => to.isConnected && (!doc.activeElement || doc.activeElement === doc.body) && to.focus({ preventScroll: true }))
}
</script>

<template>
  <LpContextMenu
    :items="menu.items"
    :title="menu.title"
    :subtitle="menu.subtitle"
    :title-image="menu.image"
    :title-icon="menu.icon"
    :touch="touch"
    :ui="ui"
    always
    no-hint
    @update:open="onOpen"
  >
    <span :ref="setAnchor" hidden data-lp-menu-anchor />
  </LpContextMenu>
</template>
