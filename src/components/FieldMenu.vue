<script setup lang="ts">
/*
 * A text field's right-click menu, mounted on the field's first right-click
 * (see useFieldMenuHost): useFieldMenu's items in an LpContextMenu whose
 * trigger is a hidden anchor. The field's box hands each right-click to the
 * anchor, at the pointer, so the menu opens where the field was clicked.
 */
import { onMounted, ref } from "vue"
import { useFieldMenu, type FieldMenuOptions } from "../composables/useFieldMenu"
import LpContextMenu from "./LpContextMenu.vue"

const props = defineProps<{
  target: () => HTMLInputElement | HTMLTextAreaElement | null
  options: FieldMenuOptions
}>()
const emit = defineEmits<{ ready: [anchor: Element] }>()

const { items } = useFieldMenu(props.target, props.options)
const anchor = ref<HTMLElement | null>(null)
onMounted(() => anchor.value && emit("ready", anchor.value))
</script>

<template>
  <LpContextMenu :items="items" :touch="false" no-hint>
    <span ref="anchor" hidden data-lp-field-menu />
  </LpContextMenu>
</template>
