<script setup lang="ts">
/*
 * LpContextMenu's open panel: the portal, the floating content, its heading
 * and its items. Loaded the first time a menu opens (LpContextMenu imports it
 * lazily), so a page of fields that each have a right-click menu carries only
 * their triggers until someone right-clicks: the floating, focus-trapping
 * and dismissing machinery behind the panel is most of a menu's weight.
 */
import { ContextMenuContent, ContextMenuPortal } from "reka-ui"
import ContextMenuItems from "./ContextMenuItems.vue"
import { holdEntrance } from "./dropdown"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import MenuScrollFade from "./MenuScrollFade.vue"
import PanelScrollbar from "./PanelScrollbar.vue"
import MenuTitle from "./MenuTitle.vue"
import { useOutsideGuard } from "../composables/useView"

defineProps<{
  items: ContextMenuItemDef[]
  to: HTMLElement | "body"
  panel: string
  itemClass?: string
  title?: string
  subtitle?: string
  titleIcon?: string
  titleImage?: string
}>()

const emit = defineEmits<{ closeAutoFocus: [event: Event] }>()

// What happens in another document (the page around a frame, or a frame in
// the page) is not "outside" for this layer.
const guardOutside = useOutsideGuard()
</script>

<template>
  <ContextMenuPortal :to="to">
    <ContextMenuContent
      :ref="(c) => holdEntrance((c as { $el?: Node } | null)?.$el)"
      @interact-outside="guardOutside"
      @escape-key-down="guardOutside"
      :collision-padding="8"
      :class="panel"
      data-lp-context-menu-panel
      data-part="panel"
      :aria-label="title"
      @close-auto-focus="emit('closeAutoFocus', $event)"
    >
      <PanelScrollbar />
        <MenuScrollFade edge="start" />
      <MenuTitle v-if="title" :title="title" :subtitle="subtitle" :icon="titleIcon" :image="titleImage" />
      <slot name="header" />
      <ContextMenuItems :items="items" :panel="panel" :item-class="itemClass">
        <template v-if="$slots.item" #item="slotProps"><slot name="item" v-bind="slotProps" /></template>
      </ContextMenuItems>
      <slot name="footer" />
      <MenuScrollFade edge="end" />
    </ContextMenuContent>
  </ContextMenuPortal>
</template>
