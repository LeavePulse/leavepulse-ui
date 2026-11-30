<script lang="ts">
// The consumer's `class` is merged into the root's own rather than appended to
// it, so opt out of the automatic pass-through that would add it a second
// time, unmerged.
export default { inheritAttrs: false }

/** The empty state's parts, for its `ui` prop, `lpConfig({ ui: { emptyState } })` and `[data-part]` CSS. */
export type EmptyStatePart = "root" | "media" | "title" | "description" | "actions"
</script>

<script setup lang="ts">
/*
 * What a list or page shows when there is nothing in it yet: a picture, a
 * line, what to do about it.
 *
 * - `#media` takes any picture in place of the round icon (an illustration,
 *   an LpAnimatedIcon, an avatar stack); `#title` and `#description` take
 *   markup where a string will not do.
 * - `align="start"` sets it flush with the content around it instead of
 *   centred: an empty section in a settings page, a panel's empty tab.
 * - `as` makes the title a heading at the right level (`h2`, `h3`) where it
 *   heads the region it empties.
 */
import { computed } from "vue"
import LpIcon from "./LpIcon.vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    icon?: string
    title?: string
    description?: string
    /**
     * Tightens the block for empty states nested inside a card or a panel,
     * where the full-page padding would dwarf its container.
     */
    compact?: boolean
    /** Centred (the default), or flush with the start of the content around it. */
    align?: "center" | "start"
    /** The title's element: a paragraph, or a heading where it heads a region. */
    as?: "p" | "h2" | "h3" | "h4"
    /** Classes for the parts: root, media, title, description, actions. */
    ui?: UiOverrides<EmptyStatePart>
  }>(),
  { align: "center", as: "p" },
)

const start = computed(() => props.align === "start")
const ui = useUi<EmptyStatePart>(
  "emptyState",
  () => ({
    // The empty state pads itself generously, which is right on a page and
    // wrong inside a small card — `class="py-2"` has to reach the root rather
    // than lose a coin toss with stylesheet order.
    root: [
      "flex flex-col",
      start.value ? "items-start px-0 text-start" : "items-center px-6 text-center",
      props.compact ? "gap-2 py-6" : "gap-3 py-12",
    ].join(" "),
    media: [
      "flex items-center justify-center rounded-pill bg-surface-soft text-muted",
      props.compact ? "size-9" : "size-12",
    ].join(" "),
    title: ["font-semibold text-ink", props.compact ? "text-sm" : ""].join(" "),
    description: "max-w-sm text-sm text-muted",
    actions: "mt-1",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div :class="rootClass" v-bind="rest" data-lp-empty-state data-part="root">
    <slot name="media">
      <div v-if="icon" :class="ui.media" data-part="media">
        <LpIcon :name="icon" :size="compact ? 16 : 22" />
      </div>
    </slot>
    <div class="flex max-w-full flex-col gap-1 [overflow-wrap:anywhere]" :class="start ? 'items-start' : ''">
      <component :is="as" v-if="title || $slots.title" :class="ui.title" data-part="title">
        <slot name="title">{{ title }}</slot>
      </component>
      <!-- The slot is for a line a string cannot carry: a command, a link. -->
      <p v-if="description || $slots.description" :class="ui.description" data-part="description">
        <slot name="description">{{ description }}</slot>
      </p>
    </div>
    <div v-if="$slots.default" :class="ui.actions" data-part="actions"><slot /></div>
  </div>
</template>
