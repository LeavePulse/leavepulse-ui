<script lang="ts">
// The consumer's `class` is merged into the root's own rather than appended to
// it, so opt out of the automatic pass-through that would add it unmerged.
export default { inheritAttrs: false }

/**
 * The quota's parts, for its `ui` prop, `lpConfig({ ui: { quota } })` and `[data-part]` CSS.
 * Named QuotaUiPart because QuotaPart is already one slice of the used amount.
 */
export type QuotaUiPart = "root" | "header" | "label" | "reading" | "bar" | "segment" | "footer" | "icon" | "legend" | "chip" | "swatch"
</script>

<script setup lang="ts">
/*
 * "Used of limit": storage, seats, API calls. A header with the reading, a bar,
 * and a line saying what is left, with the tone rising as the limit nears.
 *
 * The bar is drawn here rather than borrowed from LpProgress. LpProgress shows
 * one fraction clamped to full, which is right for progress and wrong for a
 * quota on two counts: a quota is often made of parts (a stacked bar), and an
 * exceeded quota has to SHOW the excess. Here the bar stretches to hold what is
 * used and the limit becomes a mark along it, so 12 of 10 GB reads as a bar
 * running past a line instead of as a full bar indistinguishable from 10 of 10.
 * The tone scale, the track and the header row are LpProgress's (meter.ts), so
 * the two agree on one disk and look like one family.
 */
import { computed } from "vue"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useLabels } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useRevealedValue } from "../composables/useRevealedValue"
import LpCollapse from "./LpCollapse.vue"
import LpIcon from "./LpIcon.vue"
import LpNumberFlow from "./LpNumberFlow.vue"
import LpRollingText from "./LpRollingText.vue"
import { METER_HEADER } from "./meter"
import StackedBar from "./StackedBar.vue"
import { formatAmount, quotaSegments, quotaState, type QuotaPart, type QuotaUnit } from "./quota"
import { toneLook } from "./tone"

export type QuotaLabels = {
  /** `{amount}` is what remains. */
  left: string
  /** `{amount}` is the excess. */
  over: string
  /** Shown instead of what remains when there is no limit. */
  unlimited: string
  /** The spoken reading, followed by what is left or over. `{used}`, `{limit}`. */
  reading: string
  /** `goal`: what is still to do. `{amount}`. */
  toGo: string
  /** `goal`: reached exactly. */
  reached: string
  /** `goal`: reached and passed. `{amount}` is the surplus. */
  beyond: string
  /** `goal`: the spoken reading. `{used}`, `{limit}`. */
  done: string
}

const props = withDefaults(
  defineProps<{
    used: number
    /** Unset, zero or Infinity means unlimited: the reading stays, the bar and "left" go. */
    limit?: number | null
    /** What is counted ("Storage", "Seats"). Also the accessible name. */
    label?: string
    /** `"bytes"`, a plain suffix ("seats"), or a formatter. See `formatAmount`. */
    unit?: QuotaUnit
    /**
     * What the used amount is made of. The bar stacks them and a legend names
     * them; their sum need not equal `used` (a part can be left unlisted), but
     * the bar shows the parts, so list them all if the bar should add up.
     */
    parts?: QuotaPart[]
    /** Share of the limit (0–1) where the quota turns warning. */
    warnAt?: number
    /** Share of the limit where it turns danger. Over the limit is always danger. */
    dangerAt?: number
    /** Hide the legend under a stacked bar, for a compact row where the tooltip of the page says enough. */
    hideLegend?: boolean
    /** Leave out the line saying what is left, where the reading above the bar says enough. It is still spoken. */
    hideFooter?: boolean
    /** Fill from empty when first seen. */
    animateOnMount?: boolean
    /**
     * A goal, not a limit: filling up is good. Under it the bar is the brand
     * and says what is still to do; at it, success and "Goal reached"; past it,
     * success and the surplus (never danger). `warnAt`/`dangerAt` do not apply.
     */
    goal?: boolean
    locale?: string
    labels?: Partial<QuotaLabels>
    /**
     * Classes per part: root, header (the row above the bar), label, reading
     * (used / limit), bar (the track), segment (each part on it), footer (the
     * line saying what is left), icon (its warning or check), legend, chip (a
     * legend entry), swatch (its colour dot).
     */
    ui?: UiOverrides<QuotaUiPart>
    /** Right-click menu: Copy value ("used / limit"), then `menuItems`. Default on; false leaves the browser's own. */
    menu?: boolean
    /** The app's actions, below Copy. Given, the quota is also a Tab stop, so Shift+F10 reaches them. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { limit: null, warnAt: 0.8, dangerAt: 0.9, hideLegend: false, hideFooter: false, animateOnMount: true, goal: false, menu: true },
)

const text = useLabels<QuotaLabels>(
  "quota",
  {
    left: "{amount} left",
    over: "{amount} over the limit",
    unlimited: "No limit",
    reading: "{used} of {limit} used",
    toGo: "{amount} to go",
    reached: "Goal reached",
    beyond: "{amount} beyond the goal",
    done: "{used} of {limit} done",
  },
  () => props.labels,
)
const locale = useLocale(() => props.locale)

const state = computed(() => {
  const s = quotaState(props.used, props.limit, props.warnAt, props.dangerAt)
  // A goal fills toward good: brand on the way, success once reached, never a warning.
  return props.goal && s.limited ? { ...s, tone: s.ratio >= 1 ? "success" : "brand" } : s
})
const reached = computed(() => props.goal && state.value.limited && state.value.ratio >= 1)
const look = computed(() => toneLook(state.value.tone))
const fmt = (v: number) => formatAmount(v, props.unit, locale.value)

/*
 * Without parts the used amount is one part in the tone it earns, so a single
 * bar and a stacked one share the layout, the overflow mark and the motion.
 */
const layout = computed(() =>
  quotaSegments(
    props.parts?.length ? props.parts : [{ label: props.label ?? "", value: props.used, color: look.value.color }],
    props.limit,
  ),
)

// The bar's segments ease in CSS and the figure rolls in LpNumberFlow, so only the held value is needed here.
const { el: revealAnchor, revealed, target: shownUsed } = useRevealedValue(() => props.used, {
  animateOnMount: () => props.animateOnMount,
})

const footer = computed(() => {
  const s = state.value
  if (!s.limited) return text.value.unlimited
  if (props.goal) {
    if (s.over > 0) return text.value.beyond.replace("{amount}", fmt(s.over))
    return s.remaining > 0 ? text.value.toGo.replace("{amount}", fmt(s.remaining)) : text.value.reached
  }
  if (s.over > 0) return text.value.over.replace("{amount}", fmt(s.over))
  return text.value.left.replace("{amount}", fmt(s.remaining))
})

/* Spoken: the reading, then the same verdict the footer shows. */
const valueText = computed(() =>
  state.value.limited
    ? `${(props.goal ? text.value.done : text.value.reading).replace("{used}", fmt(props.used)).replace("{limit}", fmt(props.limit as number))}, ${footer.value}`
    : `${fmt(props.used)}, ${text.value.unlimited}`,
)

// Ink while the reading is fine: a calm quota should not be coloured at all.
const readingTone = computed(() => (state.value.tone === "ok" || (props.goal && !reached.value) ? "text-ink" : look.value.text))

const ui = useUi<QuotaUiPart>(
  "quota",
  () => ({
    root: "flex w-full flex-col gap-1.5",
    header: `${METER_HEADER} gap-3 text-sm`,
    label: "truncate text-ink",
    reading: "ml-auto shrink-0 font-mono text-xs tabular-nums text-muted",
    bar: "",
    segment: "",
    footer: "flex items-center gap-1 text-xs transition-colors duration-(--duration-medium)",
    icon: "shrink-0 transition-[opacity,width] duration-(--duration-medium)",
    legend: "",
    chip: "",
    swatch: "",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

const { host, tabindex, mark, ring } = useReadingMenu({
  yields: false,
  menu: () => props.menu,
  menuItems: () => props.menuItems,
  title: () => props.label,
  items: (b) => [
    b.copyItem(state.value.limited ? `${fmt(props.used)} / ${fmt(props.limit as number)}` : fmt(props.used), b.labels.value.copyValue),
  ],
})
</script>

<template>
  <div
    :ref="(el) => (revealAnchor = el as Element | null)"
    :role="state.limited ? 'meter' : 'group'"
    :aria-valuenow="state.limited ? used : undefined"
    :aria-valuemin="state.limited ? 0 : undefined"
    :aria-valuemax="state.limited ? (limit as number) : undefined"
    :aria-valuetext="state.limited ? valueText : undefined"
    :aria-label="label"
    :class="[rootClass, ring]"
    :tabindex="tabindex"
    :data-lp-menu-host="mark"
    v-bind="rest"
    data-lp-quota
    data-part="root"
    @contextmenu="host.onContextMenu"
  >
    <div :class="ui.header" data-part="header">
      <span v-if="label" :class="ui.label" data-part="label">{{ label }}</span>
      <span :class="ui.reading" data-part="reading">
        <LpNumberFlow
          :value="shownUsed"
          :format="fmt"
          :animate-on-mount="false"
          class="transition-colors duration-(--duration-medium)"
          :class="readingTone"
        />
        <template v-if="state.limited">
          <span class="px-1">/</span>
          <LpNumberFlow :value="limit as number" :format="fmt" :animate-on-mount="false" />
        </template>
      </span>
    </div>

    <StackedBar
      v-if="state.limited || parts?.length"
      :segments="layout.segments"
      :revealed="revealed"
      :limit-at="layout.limitAt"
      :legend="false"
      :format="fmt"
      :ui="ui"
    />

    <LpCollapse :open="!hideFooter" class="-mt-1.5">
    <div class="pt-1.5">
    <div
      :class="[ui.footer, (goal ? reached : state.over > 0) ? look.text : 'text-muted']"
      data-part="footer"
    >
      <LpIcon
        :name="goal ? 'lucide:circle-check' : 'lucide:triangle-alert'"
        :size="12"
        :class="[ui.icon, (goal ? reached : state.over > 0) ? 'w-3 opacity-100' : 'w-0 opacity-0']"
        data-part="icon"
      />
      <LpRollingText :value="footer" align="start" />
    </div>
    </div>
    </LpCollapse>

    <!-- The legend under a stacked bar: StackedBar's own, after the footer line. -->
    <!-- Folds away and back with `hideLegend`, taking the root's gap above it
         along (pulled back by the negative margin), so nothing jumps at the end. -->
    <LpCollapse :open="!!parts?.length && !hideLegend" class="-mt-1.5">
      <div class="pt-2.5"><StackedBar :segments="layout.segments" :format="fmt" :bar="false" :ui="ui" /></div>
    </LpCollapse>
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </div>
</template>
