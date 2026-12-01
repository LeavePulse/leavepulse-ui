<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The delta's parts, for its `ui` prop, `lpConfig({ ui: { delta } })` and `[data-part]` CSS. */
export type DeltaPart = "root" | "icon"
</script>

<script setup lang="ts">
/*
 * A change at a glance: "+12%" in green, "−3 ms" in green when lower is better,
 * for a table cell, a list row, a KPI card's corner.
 *
 *   <LpDelta :value="12.4" suffix="%" />
 *   <LpDelta :value="-30" suffix=" ms" invert />      lower latency is the good way
 *
 * - The sign, an arrow and the tone follow the value (or `trend` when it is
 *   text); `invert` makes down the good direction. The same rule as LpStat's.
 * - `variant="badge"` (default) is a tinted pill, `plain` just coloured text.
 */
import { computed } from "vue"
import { useLocale } from "../composables/useLocale"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { deltaDirection, deltaTone, formatDelta, type DeltaDirection } from "./delta"
import LpIcon from "./LpIcon.vue"
import { TONES } from "./tone"

const props = withDefaults(
  defineProps<{
    value: number | string
    suffix?: string
    /** Down is the good direction (latency, errors, cost). */
    invert?: boolean
    /** Direction for a text value, or to override the sign. */
    trend?: DeltaDirection | "auto"
    variant?: "badge" | "plain"
    /** Hide the arrow. */
    noIcon?: boolean
    /** Classes per part: root (the pill or the text), icon (the arrow). */
    ui?: UiOverrides<DeltaPart>
  }>(),
  { trend: "auto", variant: "badge", invert: false, noIcon: false },
)

const locale = useLocale()
const dir = computed(() => deltaDirection(props.value, props.trend))
const look = computed(() => TONES[deltaTone(dir.value, props.invert)])
const icon = computed(() => (dir.value === "up" ? "lucide:arrow-up-right" : dir.value === "down" ? "lucide:arrow-down-right" : "lucide:minus"))

const ui = useUi<DeltaPart>(
  "delta",
  () => ({
    root: [
      "inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-medium tabular-nums",
      props.variant === "badge" ? `rounded-pill px-1.5 py-0.5 ${look.value.chip}` : look.value.text,
    ].join(" "),
    icon: "",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <span v-bind="rest" :class="rootClass" data-lp-delta data-part="root" :data-direction="dir">
    <LpIcon v-if="!noIcon" :name="icon" :size="12" :class="ui.icon || undefined" aria-hidden="true" data-part="icon" />
    {{ formatDelta(value, suffix, locale) }}
  </span>
</template>
