<script setup lang="ts">
/*
 * The search field at the top of a long menu panel (a submenu of a few hundred
 * options): typing narrows the rows under it by their labels and keywords.
 * Internal: ContextMenuItems draws it for an item with `search`, LpDropdownMenu
 * for its own `search`.
 *
 * The field keeps the keys a menu would take for itself: letters would start
 * the menu's typeahead and pull focus onto a row, Left would close the
 * submenu, Home and End would jump rows. Down (and Enter on a lone match)
 * hands over to the rows, and Up on the first row comes back here.
 */
import { onBeforeUnmount, onMounted, ref } from "vue"
import LpInput from "./LpInput.vue"

const props = defineProps<{
  placeholder: string
  /** Focus the field as the panel opens, so typing starts at once. */
  autofocus?: boolean
}>()

const query = defineModel<string>({ default: "" })
const root = ref<HTMLElement | null>(null)

const ITEM = '[role^="menuitem"]:not([data-disabled])'

function rows(): HTMLElement[] {
  const panel = root.value?.closest('[role="menu"]')
  return panel ? [...panel.querySelectorAll<HTMLElement>(ITEM)].filter((el) => el.closest('[role="menu"]') === panel) : []
}

function field(): HTMLInputElement | null {
  return root.value?.querySelector("input") ?? null
}

function onKey(event: KeyboardEvent) {
  if (event.key === "Escape" || event.key === "Tab") return
  if (event.key === "ArrowDown") {
    event.preventDefault()
    rows()[0]?.focus()
  } else if (event.key === "Enter") {
    event.preventDefault()
    const found = rows()
    if (found.length === 1) found[0]!.click()
    else found[0]?.focus()
  }
  event.stopPropagation()
}

/* Up on the first row returns to the field; letters typed on a row go into it. */
function onPanelKey(event: KeyboardEvent) {
  const input = field()
  if (!input || event.target === input || event.defaultPrevented) return
  if (event.key === "ArrowUp" && rows()[0] === event.target) {
    event.preventDefault()
    event.stopPropagation()
    input.focus()
  } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && event.key !== " ") {
    event.preventDefault()
    event.stopPropagation()
    query.value += event.key
    input.focus()
  }
}

let panel: Element | null = null
const listener = (event: Event) => onPanelKey(event as KeyboardEvent)
onMounted(() => {
  panel = root.value?.closest('[role="menu"]') ?? null
  panel?.addEventListener("keydown", listener, { capture: true })
  if (props.autofocus) requestAnimationFrame(() => field()?.focus())
})
onBeforeUnmount(() => panel?.removeEventListener("keydown", listener, { capture: true }))
</script>

<template>
  <div ref="root" class="px-1 pt-0.5 pb-1" data-lp-menu-search @keydown="onKey">
    <LpInput
      v-model="query"
      size="sm"
      type="search"
      icon="lucide:search"
      clearable
      :placeholder="placeholder"
      :aria-label="placeholder"
      autocomplete="off"
      enterkeyhint="search"
    />
  </div>
</template>
