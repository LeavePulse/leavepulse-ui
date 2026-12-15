<script setup lang="ts">
/*
 * The surface under a pressable row or card (LpObjectRow, LpCard): a link
 * (`link`) or a button stretched over the whole of it, beneath the content,
 * so a press anywhere opens it while the actions above stay their own
 * controls. Never a parent of those actions, so no button sits in a button.
 */
import type { ResolvedLink } from "./link"

withDefaults(
  defineProps<{
    link: ResolvedLink | null
    /** A button surface (no link): Enter, Space and a click emit `select`. */
    pressable: boolean
    label?: string
    /** The link opens in a new tab, with `rel="noopener noreferrer"`. */
    external?: boolean
    /** The row is the selected one; left out, the surface says nothing about it (a card). */
    selected?: boolean
  }>(),
  { selected: undefined },
)

const emit = defineEmits<{ (e: "select"): void }>()

function onKey(event: KeyboardEvent) {
  if (event.key !== "Enter" && event.key !== " ") return
  event.preventDefault()
  emit("select")
}
</script>

<template>
  <component
    :is="link.is"
    v-if="link"
    v-bind="link.props"
    :target="external ? '_blank' : undefined"
    :rel="external ? 'noopener noreferrer' : undefined"
    :aria-label="label"
    :aria-current="selected ? 'true' : undefined"
    data-part="link"
  />
  <span
    v-else-if="pressable"
    role="button"
    tabindex="0"
    :aria-label="label"
    :aria-pressed="selected"
    data-part="link"
    @click="emit('select')"
    @keydown="onKey"
  />
</template>
