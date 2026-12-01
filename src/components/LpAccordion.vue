<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** One section of an LpAccordion. */
export interface AccordionItem {
  value: string
  title: string
  /** A muted line under the title. */
  description?: string
  icon?: string
  disabled?: boolean
}

/** Wording of LpAccordion's right-click menu. */
export type AccordionLabels = { expandAll: string; collapseAll: string }

/** The accordion's parts, for its `ui` prop, `lpConfig({ ui: { accordion } })` and `[data-part]` CSS. */
export type AccordionPart = "root" | "item" | "heading" | "trigger" | "icon" | "text" | "title" | "description" | "chevron" | "body"
</script>

<script setup lang="ts">
/*
 * Sections that fold, as a set: a settings page in groups, a FAQ, the steps of
 * a long form. LpDisclosure is one such section on its own.
 *
 *   <LpAccordion v-model="open" :items="sections">
 *     <template #network>…</template>
 *     <template #default="{ item }">…any section without its own slot…</template>
 *   </LpAccordion>
 *
 * - `multiple` lets several stay open (v-model is then an array); otherwise
 *   opening one closes the others, and `collapsible=false` keeps one open.
 * - Each header is a button with aria-expanded; ↑ ↓ Home End move between
 *   headers. The body folds with LpCollapse's motion.
 * - A header's right-click menu opens every section (with `multiple`) or
 *   shuts them all.
 */
import { computed, ref, useId } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useLabels } from "../composables/useLpConfig"
import LpCollapse from "./LpCollapse.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"

const props = withDefaults(
  defineProps<{
    items: AccordionItem[]
    multiple?: boolean
    /** Single mode: whether the open section can be closed, leaving none. */
    collapsible?: boolean
    labels?: Partial<AccordionLabels>
    /** The headers' level in the page outline (3 by default): under an h1, 2. */
    headingLevel?: 2 | 3 | 4 | 5 | 6
    /**
     * Classes for the parts: root (the bordered stack), item (one section),
     * heading (the h element), trigger (the header button), icon, text (the
     * column holding title and description), title, description, chevron,
     * body (the folding content's padding box).
     */
    ui?: UiOverrides<AccordionPart>
  }>(),
  { multiple: false, collapsible: true, headingLevel: 3 },
)
const model = defineModel<string | string[] | null>({ default: null })

const uid = useId()
const openSet = computed(() => new Set(Array.isArray(model.value) ? model.value : model.value ? [model.value] : []))

function toggle(item: AccordionItem) {
  if (item.disabled) return
  const isOpen = openSet.value.has(item.value)
  if (props.multiple) {
    const next = new Set(openSet.value)
    if (isOpen) next.delete(item.value)
    else next.add(item.value)
    model.value = props.items.map((i) => i.value).filter((v) => next.has(v))
  } else if (isOpen) {
    if (props.collapsible) model.value = null
  } else model.value = item.value
}

const labels = useLabels<AccordionLabels>("accordion", { expandAll: "Expand all", collapseAll: "Collapse all" }, () => props.labels)
const menu = computed<ContextMenuItemDef[]>(() => [
  ...(props.multiple
    ? [{ label: labels.value.expandAll, icon: "lucide:chevrons-up-down", disabled: props.items.every((i) => i.disabled || openSet.value.has(i.value)), onSelect: () => (model.value = props.items.filter((i) => !i.disabled).map((i) => i.value)) }]
    : []),
  { label: labels.value.collapseAll, icon: "lucide:chevrons-down-up", disabled: !openSet.value.size || (!props.multiple && !props.collapsible), onSelect: () => (model.value = props.multiple ? [] : null) },
])

const headers = ref<HTMLButtonElement[]>([])
function onKeydown(event: KeyboardEvent, i: number) {
  const enabled = props.items.map((it, k) => (it.disabled ? -1 : k)).filter((k) => k >= 0)
  const at = enabled.indexOf(i)
  let to: number | undefined
  if (event.key === "ArrowDown") to = enabled[(at + 1) % enabled.length]
  else if (event.key === "ArrowUp") to = enabled[(at - 1 + enabled.length) % enabled.length]
  else if (event.key === "Home") to = enabled[0]
  else if (event.key === "End") to = enabled[enabled.length - 1]
  if (to === undefined) return
  event.preventDefault()
  headers.value.find((el) => el.dataset.index === String(to))?.focus()
}

const ui = useUi<AccordionPart>(
  "accordion",
  () => ({
    root: "flex flex-col divide-y divide-line rounded-card border border-line",
    item: "",
    heading: "m-0",
    trigger:
      "group flex w-full items-center gap-3 px-4 py-3 text-start text-sm outline-none transition-colors hover:bg-ink/[0.03] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    icon: "shrink-0 text-muted",
    text: "flex min-w-0 flex-1 flex-col",
    title: "font-semibold text-ink",
    description: "text-xs text-muted",
    chevron: "shrink-0 text-muted transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] group-aria-expanded:rotate-180",
    body: "px-4 pb-4 pt-1 text-sm text-muted-strong",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div data-part="root" v-bind="rest" :class="rootClass" data-lp-accordion>
    <section v-for="(item, i) in items" :key="item.value" :data-state="openSet.has(item.value) ? 'open' : 'closed'" :class="ui.item" data-part="item">
      <component :is="`h${headingLevel}`" :class="ui.heading" data-part="heading">
        <LpContextMenu :items="menu" :title="item.title">
        <button
          :id="`${uid}-h-${i}`"
          ref="headers"
          type="button"
          :data-index="i"
          :aria-expanded="openSet.has(item.value) ? 'true' : 'false'"
          :aria-controls="`${uid}-b-${i}`"
          :aria-disabled="item.disabled || (!multiple && !collapsible && openSet.has(item.value)) ? 'true' : undefined"
          :class="[ui.trigger, item.disabled ? 'cursor-not-allowed opacity-55' : '']"
          data-part="trigger"
          @click="toggle(item)"
          @keydown="onKeydown($event, i)"
        >
          <LpIcon v-if="item.icon" :name="item.icon" :size="16" :class="ui.icon" data-part="icon" />
          <span :class="ui.text" data-part="text">
            <span :class="ui.title" data-part="title">{{ item.title }}</span>
            <span v-if="item.description" :class="ui.description" data-part="description">{{ item.description }}</span>
          </span>
          <LpIcon name="lucide:chevron-down" :size="16" :class="ui.chevron" data-part="chevron" />
        </button>
        </LpContextMenu>
      </component>
      <LpCollapse :id="`${uid}-b-${i}`" :open="openSet.has(item.value)" role="region" :aria-labelledby="`${uid}-h-${i}`">
        <div :class="ui.body" data-part="body">
          <slot :name="item.value" :item="item">
            <slot :item="item" />
          </slot>
        </div>
      </LpCollapse>
    </section>
  </div>
</template>
