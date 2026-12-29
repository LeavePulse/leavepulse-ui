<script lang="ts">
// The consumer's class merges with the root's own (it was appended, so stylesheet order picked the winner).
export default { inheritAttrs: false }

/** The section's parts, for its `ui` prop, `lpConfig({ ui: { section } })` and `[data-part]` CSS. */
export type SectionPart = "root" | "title" | "description" | "actions" | "count" | "body"
</script>

<script setup lang="ts">
/*
 * A section heading: a title, an optional line under it and actions on the
 * right. The section's content usually goes after it; put inside, in the
 * default slot, it takes the full width under the heading.
 *
 *   <LpSection title="Recent invoices">
 *     <template #actions><LpButton size="sm">Export</LpButton></template>
 *   </LpSection>
 *
 * This is the block every app rebuilt: ~140 hand-written headings across the
 * three of them, each picking its own size, its own gap, its own alignment.
 * Apps kept extracting their own page header with the same title,
 * description and actions slot: the shape is shared, not one app's habit.
 *
 * What it deliberately does NOT do:
 *
 * - It draws no container. In the panel these headings sit inside LpCard; in
 *   the cabinet they sit inside `glass rounded-3xl` blocks and, more often,
 *   directly on the page. Owning a border here would fight two of the three.
 * - It has no icon slot of its own beyond `icon`. The panel coloured each
 *   heading's icon from the raw palette (amber beside rose beside sky) in
 *   pages where none of those states were amber, rose or blue. One muted
 *   colour, or none.
 *
 * `level` is the visual size and is independent of `as`, the heading element:
 * a page's main heading may need to be an h1 rendered small, and a card's
 * heading an h3 rendered large. Tying them together is what made consumers
 * reach past the component for a raw <h2> again.
 */
import { computed } from "vue"
import { tv, type VariantProps } from "tailwind-variants"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { warnUnknownSlots } from "../composables/devWarn"
import LpIcon from "./LpIcon.vue"
import LpNumberFlow from "./LpNumberFlow.vue"

const section = tv({
  slots: {
    // `min-w-0`: as a grid or flex item it would be as wide as a table or a chart inside, and push the page out.
    root: "flex min-w-0 flex-wrap justify-between gap-x-4 gap-y-2",
    title: "font-semibold text-ink",
    description: "mt-1 text-sm text-muted",
    actions: "flex min-w-0 shrink flex-wrap items-center gap-2",
    count: "text-xs font-medium tabular-nums text-muted",
  },
  variants: {
    // Where the actions sit against a two-line block. With a description the
    // heading is the top line, so the actions belong level with THAT rather
    // than floating to the middle of the pair. With no description there is
    // only one line, and pinning to the top instead misaligns anything taller
    // than the text (an input, a segmented control) by a couple of pixels.
    described: {
      true: { root: "items-start" },
      false: { root: "items-center" },
    },
    // A subheading over a group of fields: quieter than a section's heading.
    tone: {
      default: {},
      muted: { title: "font-medium text-muted" },
    },
    level: {
      sm: { title: "text-sm" },
      md: { title: "text-base" },
      lg: { title: "text-lg tracking-tight" },
      xl: { title: "text-xl tracking-tight" },
      // A site's sections: a landing page's heading over a block, not a panel's.
      "2xl": { title: "text-2xl tracking-tight text-balance", description: "mt-2 text-base" },
      "3xl": { title: "text-3xl tracking-tight text-balance sm:text-4xl", description: "mt-3 text-base sm:text-lg" },
      // The group label over a block of tiles or rows: the one place capitals
      // with wide tracking belong, so a page's eyebrows all read the same.
      eyebrow: { title: "text-xs font-semibold uppercase tracking-[0.08em] text-muted", description: "mt-0.5 text-xs" },
    },
  },
  defaultVariants: { level: "md", described: false, tone: "default" },
})

type SectionVariants = VariantProps<typeof section>

const props = withDefaults(
  defineProps<{
    title?: string
    /** One line under the title. */
    description?: string
    /** Iconify name shown before the title, e.g. "lucide:server". */
    icon?: string
    /** `muted`: a quiet subheading (a group of fields inside a section). */
    tone?: SectionVariants["tone"]
    /**
     * Visual size. Independent of `as`, see the note above. `2xl` and `3xl`
     * are for the sections of a site rather than of a panel. `eyebrow` is the
     * small capitals label over a group (12px, 0.08em tracking, a 14px icon):
     * LpStatGroup's heading, a list's group name, a settings group.
     */
    level?: SectionVariants["level"]
    /**
     * A count after the title, muted: how many rows the group holds. Numbers
     * are grouped in the locale and roll when they change. The `meta` slot
     * takes anything richer (a badge, a status dot).
     */
    count?: number | string
    /** The heading element to render. Pick it for the document outline. */
    as?: "h1" | "h2" | "h3" | "h4" | "p"
    /** Classes for the parts: root, title, description, actions, count. */
    ui?: UiOverrides<SectionPart>
  }>(),
  { level: "md", as: "h2" },
)

/*
 * `title` and `description` each come in two forms, and they are one opening
 * rather than two: the prop is what the slot renders when nothing fills it.
 * Both are a plain string nine times out of ten (usually a t() call), and
 * making those pass through a <template> would tax the common case for the
 * sake of the rare one. But the rare one is real (a name with an id after it,
 * a description carrying a link), and without the slot it is what sends people
 * back to hand-writing the block the component exists to standardise.
 */
const slots = defineSlots<{
  /** The section's content, full width under the heading, for a section kept as one element. */
  default?: () => unknown
  /** Title markup, when a plain string is not enough. */
  title?: () => unknown
  /** Description markup, when a plain string is not enough. */
  description?: () => unknown
  /** Right-aligned controls: buttons, filters, a count. */
  actions?: () => unknown
  /** Extra content beside the title: a badge, a count, a status dot. */
  meta?: () => unknown
}>()

warnUnknownSlots("LpSection", slots, ["default", "title", "description", "actions", "meta"])

// Either form counts as "described": the actions align against a two-line
// block whether the second line came from the prop or the slot.
const hasDescription = computed(() => !!props.description || !!slots.description)

const classes = computed(() =>
  section({ level: props.level, described: hasDescription.value, tone: props.tone }),
)
const ui = useUi<SectionPart>(
  "section",
  () => ({
    root: classes.value.root(),
    title: classes.value.title(),
    description: classes.value.description(),
    actions: classes.value.actions(),
    count: classes.value.count(),
    body: "min-w-0 basis-full",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-section data-part="root">
    <!-- `flex-1` matters as much as the least width: without it a long description
         stretches this column across the whole row, and the actions wrap to a
         line of their own even when they would have fitted beside the title.
         With it the column takes the space that is left and shrinks first.

         `overflow-wrap: anywhere` covers the title AND the description in one
         place. Both routinely carry something with no spaces in it (a
         hostname, a URL, a container id), and an unbreakable run pushes
         straight out through the side of whatever card the section sits in.
         The least width lets the column shrink; only this lets the text inside it give
         way. `break-words` was not enough: the title is an item of a flex row,
         and break-word leaves its minimum width at the whole run, so a hash
         in a title widened a phone page until the browser zoomed it out.

         The least width is what sends the actions under the heading: at
         `min-w-0` two buttons on a phone squeezed it to a letter a line
         before anything wrapped. A description needs more room than a title. -->
    <div :class="['flex-1 [overflow-wrap:anywhere]', hasDescription ? 'min-w-[min(100%,12rem)]' : 'min-w-[min(100%,6rem)]']">
      <div class="flex flex-wrap items-center gap-2">
        <LpIcon v-if="icon" :name="icon" :size="level === 'eyebrow' ? 14 : 16" class="shrink-0 text-muted" />
        <component :is="as" :class="ui.title" data-part="title">
          <slot name="title">{{ title }}</slot>
        </component>
        <span v-if="count != null" :class="ui.count" data-part="count">
          <LpNumberFlow v-if="typeof count === 'number'" :value="count" grouped :animate-on-mount="false" />
          <template v-else>{{ count }}</template>
        </span>
        <slot name="meta" />
      </div>
      <p v-if="hasDescription" :class="ui.description" data-part="description">
        <slot name="description">{{ description }}</slot>
      </p>
    </div>

    <div v-if="$slots.actions" :class="ui.actions" data-part="actions">
      <slot name="actions" />
    </div>

    <div v-if="$slots.default" :class="ui.body" data-part="body">
      <slot />
    </div>
  </div>
</template>
