<script setup lang="ts">
/*
 * A component's right-click menu, mounted on its first right-click (see
 * useMenuHost): the items its `build` makes from the shared builders, in an
 * LpContextMenu whose trigger is a hidden anchor. The component hands each
 * right-click to the anchor, at the pointer, so the menu opens where it was
 * asked for, headed by the name of what was hit when `build` gives one.
 */
import { computed, onMounted, ref } from "vue"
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
onMounted(() => anchor.value && emit("ready", anchor.value))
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
  >
    <span ref="anchor" hidden data-lp-menu-anchor />
  </LpContextMenu>
</template>
