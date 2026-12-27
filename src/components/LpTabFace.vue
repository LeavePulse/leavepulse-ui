<script lang="ts">
/** A tab face's parts, for its `ui` prop, `lpConfig({ ui: { tabFace } })` and `[data-part]` CSS. */
export type TabFacePart = "icon" | "label" | "badge"
</script>

<script setup lang="ts">
/*
 * What a tab shows: its icon with a dot or a count on the corner, its label,
 * and a trailing dot or count where there is no icon to carry them. Shared by
 * LpTabs and LpBottomNav, so a section tab and a page in the bottom bar read
 * the same. Not exported on its own.
 *
 * `expand` (with `bottom`) is the expanding bar: the icon alone, the label
 * opening beside it only while the tab is active, on the kit's spring curve.
 * The label stays in the accessibility tree while folded, so the tab keeps
 * its name.
 */
import { computed } from "vue"
import AttentionDot from "./AttentionDot.vue"
import LpBadge from "./LpBadge.vue"
import LpIcon from "./LpIcon.vue"
import LpRollingText from "./LpRollingText.vue"
import type { BarLabels } from "../composables/useBarLabels"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = defineProps<{
  item: { label: string; icon?: string; dot?: boolean; badge?: number | string }
  bottom?: boolean
  compact?: boolean
  active?: boolean
  iconSize?: number
  /** Bottom bar only: the label opens beside the icon while active, folded otherwise. */
  expand?: boolean
  /** Bottom bar only: how the labels fit under a larger system font (useBarLabels). */
  labels?: BarLabels
  /** Classes for the face's parts: icon (the icon with its corner dot or count), label, badge (the count chip). */
  ui?: UiOverrides<TabFacePart>
}>()

const ui = useUi<TabFacePart>(
  "tabFace",
  () => ({
    icon: "relative z-10 inline-flex",
    label: props.expand && props.item.icon
      ? "relative z-10 grid min-w-0 transition-[grid-template-columns,opacity] duration-[var(--duration-slow)] ease-[var(--ease-spring)] motion-reduce:transition-none"
      : "relative z-10",
    badge: props.bottom && props.item.icon ? "absolute -right-3 -top-1.5 min-w-[18px] justify-center" : "relative z-10 min-w-[18px] justify-center",
  }),
  () => props.ui,
)
const scaled = computed(() => (props.labels && props.labels.scale < 1 ? { fontSize: `${props.labels.scale}em` } : undefined))
</script>

<template>
  <span v-if="item.icon" :class="ui.icon" data-part="icon">
    <LpIcon :name="item.icon" :size="iconSize ?? (bottom ? 22 : 14)" />
    <AttentionDot v-if="item.dot" corner />
    <!-- On a bottom bar the count rides on the icon's corner, as phone
         navs draw it: the label under the icon has no room beside it. -->
    <Transition name="lp-tab-badge">
      <LpBadge
        v-if="bottom && item.badge != null"
        size="sm"
        :tone="active ? 'brand' : 'neutral'"
        :class="ui.badge"
        data-part="badge"
      >
        <LpRollingText :value="item.badge" />
      </LpBadge>
    </Transition>
  </span>
  <span
    v-if="expand && item.icon && !labels?.iconsOnly"
    :style="scaled"
    :class="[ui.label, active ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0']"
    data-lp-tab-label
    data-part="label"
  >
    <span class="min-w-0 truncate"><span class="ps-1.5">{{ item.label }}</span></span>
  </span>
  <span v-else :class="labels?.iconsOnly && item.icon ? 'sr-only' : [ui.label, bottom ? 'max-w-full truncate' : compact && item.icon ? 'sr-only' : '']" :style="scaled" data-part="label">{{ item.label }}</span>
  <AttentionDot v-if="item.dot && !item.icon" />
  <!-- The count rolls when it changes, and the chip scales in and out
       rather than popping. -->
  <Transition name="lp-tab-badge">
    <LpBadge
      v-if="!(bottom && item.icon) && item.badge != null"
      size="sm"
      :tone="active ? 'brand' : 'neutral'"
      :class="ui.badge"
      data-part="badge"
    >
      <LpRollingText :value="item.badge" />
    </LpBadge>
  </Transition>
</template>
