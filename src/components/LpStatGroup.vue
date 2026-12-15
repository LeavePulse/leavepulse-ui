<script lang="ts">
// The consumer's class merges with the root's own.
export default { inheritAttrs: false }

/** The stat group's parts, for its `ui` prop, `lpConfig({ ui: { statGroup } })` and `[data-part]` CSS. */
export type StatGroupPart = "root" | "grid"
</script>

<script setup lang="ts">
/*
 * A group of metric tiles under one eyebrow heading: "VOICE" over three
 * tiles, "SUPPORT" over two. The stats inside are tiles (LpStat's `tile`
 * variant) unless they say otherwise, laid in an even grid where every tile
 * is as tall as the tallest, so a hint on one of them does not leave the
 * others short.
 *
 *   <LpStatGroup title="Voice" icon="lucide:mic">
 *     <LpStat label="This week" :value="14" value-suffix=" h" :delta="2.5" />
 *     <LpStat label="Daily average" value="2 h 6 min" />
 *     <LpStat label="Best day" value="Thu" hint="4 h 40 min" />
 *   </LpStatGroup>
 *
 * It replaces the hand-made metric rows an app grows four ways of drawing (a
 * caps label over a bare figure, a chip with an icon, a small coloured number,
 * a tile): one shape, one rhythm. `surface="card"` (the default) sets the
 * group on the raised card with the tiles inset inside it; `none` leaves the
 * tiles on the page, for a group already inside a card.
 */
import { computed, provide } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpSection from "./LpSection.vue"
import { STAT_GROUP } from "./statGroup"

const props = withDefaults(
  defineProps<{
    /** The eyebrow over the tiles (written as given; shown in capitals). */
    title?: string
    /** Iconify name before the title. */
    icon?: string
    /** One quiet line under the title: the period, the scope. */
    description?: string
    /**
     * Tiles per row when the group is wide enough: 2, 3 or 4. Unset, as many
     * as there are tiles, up to 4 (one row of three is three columns, not four
     * with a gap). Measured on the group's own width (a container query), so a
     * narrow group stacks two to a row, then one, wherever it sits.
     */
    columns?: 1 | 2 | 3 | 4
    /** `card`: the group on its own raised card; `none`: just the heading and the grid. */
    surface?: "card" | "none"
    /** The heading element (the outline), as on LpSection. */
    as?: "h2" | "h3" | "h4" | "p"
    /** Classes for the parts: root, grid. */
    ui?: UiOverrides<StatGroupPart>
  }>(),
  { surface: "card", as: "h3" },
)

const slots = defineSlots<{
  /** The stats (LpStat), tiles by default. */
  default?: () => unknown
  /** Beside the heading, on the right: a period switch, a link. */
  actions?: () => unknown
}>()

provide(STAT_GROUP, true)

/* By the group's own width, not the window's: a group in a side column of a wide page stacks. Two columns start at 18rem, so a phone (about 22rem of content) shows tiles in pairs. */
const COLUMNS = {
  1: "grid-cols-1",
  2: "grid-cols-1 @[18rem]:grid-cols-2",
  3: "grid-cols-1 @[18rem]:grid-cols-2 @xl:grid-cols-3",
  4: "grid-cols-1 @[18rem]:grid-cols-2 @3xl:grid-cols-4",
} as const

/* Counted from what the slot renders, so a row of three is three columns. */
function tileCount(): number {
  const nodes = slots.default?.() as { type: unknown; children?: unknown }[] | undefined
  if (!Array.isArray(nodes)) return 3
  const flat = nodes.flatMap((n) => (typeof n.type === "symbol" && Array.isArray(n.children) ? (n.children as unknown[]) : [n]))
  return Math.max(1, flat.filter((n) => n && typeof (n as { type: unknown }).type !== "symbol").length)
}
const cols = computed(() => props.columns ?? (Math.min(4, tileCount()) as 1 | 2 | 3 | 4))

const ui = useUi<StatGroupPart>(
  "statGroup",
  () => ({
    root: props.surface === "card" ? "@container flex flex-col gap-3 rounded-card bg-surface-raised p-5" : "@container flex flex-col gap-3",
    grid: `grid auto-rows-fr gap-3 ${COLUMNS[cols.value]}`,
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <section v-bind="rest" :class="rootClass" data-lp-stat-group data-part="root">
    <LpSection v-if="title || $slots.actions" :title="title" :icon="icon" :description="description" level="eyebrow" :as="as">
      <template v-if="$slots.actions" #actions><slot name="actions" /></template>
    </LpSection>
    <div :class="ui.grid" data-part="grid">
      <slot />
    </div>
  </section>
</template>
