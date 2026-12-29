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
    /** Id of the element whose text names the surface, when there is no `label`. */
    labelledby?: string
    /** The link opens in a new tab, with `rel="noopener noreferrer"`. */
    external?: boolean
    /** The row is the selected one; left out, the surface says nothing about it (a card). */
    selected?: boolean
    /** One of a radio group's choices (LpObjectRowGroup): `selected` is its checked state. */
    radio?: boolean
    /** Holds the Tab stop; off, it is reached by the arrow keys only (a radio group's other rows). */
    tabbable?: boolean
    disabled?: boolean
  }>(),
  { selected: undefined, radio: false, tabbable: true, disabled: false },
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
    :aria-labelledby="label ? undefined : labelledby"
    :aria-current="selected ? 'true' : undefined"
    data-part="link"
  />
  <span
    v-else-if="pressable"
    :role="radio ? 'radio' : 'button'"
    :tabindex="tabbable ? 0 : -1"
    :aria-label="label"
    :aria-labelledby="label ? undefined : labelledby"
    :aria-pressed="radio ? undefined : selected"
    :aria-checked="radio ? !!selected : undefined"
    :aria-disabled="disabled || undefined"
    data-part="link"
    @click="!disabled && emit('select')"
    @keydown="!disabled && onKey($event)"
  />
</template>
