<script setup lang="ts">
/*
 * A text field's right-click menu, mounted on the field's first right-click
 * (see useFieldMenuHost): useFieldMenu's items in an LpContextMenu whose
 * trigger is a hidden anchor. The field's box hands each right-click to the
 * anchor, at the pointer, so the menu opens where the field was clicked.
 */
import { useFieldMenu, type FieldMenuOptions } from "../composables/useFieldMenu"
import LpContextMenu from "./LpContextMenu.vue"

const props = defineProps<{
  target: () => HTMLInputElement | HTMLTextAreaElement | null
  options: FieldMenuOptions
}>()
const emit = defineEmits<{ ready: [anchor: Element] }>()

const { items } = useFieldMenu(props.target, props.options)
/*
 * The anchor arrives through a function ref: reka's as-child trigger clones the
 * slot's element, and a string ref on it was not always written back (the
 * second field's menu in an LpFrame never got its anchor, never said ready, and
 * its first right-click opened nothing). A function ref is called on every mount.
 */
let told = false
function setAnchor(el: unknown) {
  if (told || !(el instanceof Object) || !("isConnected" in el)) return
  told = true
  emit("ready", el as Element)
}
</script>

<template>
  <LpContextMenu :items="items" :touch="false" no-hint>
    <span :ref="setAnchor" hidden data-lp-field-menu />
  </LpContextMenu>
</template>
