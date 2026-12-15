<script lang="ts">
// The consumer's `class` is merged into the root's own rather than appended to
// it, so opt out of the automatic pass-through that would add it unmerged.
export default { inheritAttrs: false }

/** The relative time's parts, for its `ui` prop, `lpConfig({ ui: { relativeTime } })` and `[data-part]` CSS. */
export type RelativeTimePart = "root"
</script>

<script setup lang="ts">
/*
 * A date said the way people say it ("3 min ago", "in 2 h"), kept true as time
 * passes, with the exact date one hover away.
 *
 * Each instance sleeps until its own text would change (useNow with the
 * formatter's `refreshIn`): a "just now" wakes in seconds, a "last month" once
 * an hour, so a table of old rows costs almost nothing between changes. When
 * the text does change it rolls to the new one, so "4 min ago" becoming
 * "5 min ago" is seen as the same clock moving.
 */
import { computed } from "vue"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useLocale } from "../composables/useLocale"
import { intlHourCycle, useTimeConfig } from "../composables/useTimeConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useNow } from "../composables/useNow"
import LpRollingText from "./LpRollingText.vue"
import LpTooltip from "./LpTooltip.vue"
import { formatRelativeTime } from "./relativeTime"
import { toEpoch } from "./timeSpan"

const props = withDefaults(
  defineProps<{
    /** A Date, an ISO string or epoch milliseconds. */
    date: Date | string | number
    /** Intl's width: `long` "3 minutes ago", `short` "3 min. ago", `narrow` "3m ago". */
    format?: Intl.RelativeTimeFormatStyle
    /** Within this many ms of now it reads "now" rather than counting seconds. */
    nowWithin?: number
    /**
     * Show the exact date on hover and focus. Off, it moves to the native
     * `title` instead, for a dense log where tooltips would get in the way of
     * reading; it is never shown both ways at once, which would stack two
     * hints on one hover.
     */
    tooltip?: boolean
    /** How the exact date is written. Defaults to the full date with the time. */
    absolute?: Intl.DateTimeFormatOptions
    locale?: string
    /** Classes for the parts: root (the `<time>` element). */
    ui?: UiOverrides<RelativeTimePart>
    /**
     * Right-click menu: Copy date (as the tip writes it), Copy as ISO 8601,
     * then `menuItems`. Default on; false leaves the browser's own. In a row
     * with a menu, it leaves the right-click to the row.
     */
    menu?: boolean
    /** The app's actions, below the copies. Given, the time is also a Tab stop (it is one anyway with its tip). */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { format: "long", tooltip: true, nowWithin: 45_000, menu: true },
)

const locale = useLocale(() => props.locale)
const time = useTimeConfig()
const at = computed(() => toEpoch(props.date))
const options = computed(() => ({ locale: locale.value, style: props.format, nowWithin: props.nowWithin }))

/*
 * The clock wakes only when this text would change (`refreshIn`): a "just
 * now" in seconds, a "last month" once an hour, nothing while the tab is
 * hidden. A new date or wording reschedules it, since the wait planned for the
 * old one may be far too long for the new.
 */
const now = useNow(true, {
  nextIn: (t) => formatRelativeTime(at.value, t, options.value).refreshIn,
  restartOn: () => [at.value, locale.value, props.format, props.nowWithin],
})
const reading = computed(() => formatRelativeTime(at.value, now.value, options.value))

const exact = computed(() => {
  if (!Number.isFinite(at.value)) return ""
  const { zoned, timeZone, hourCycle } = time.value
  const zone = zoned ? { timeZone } : {}
  return new Intl.DateTimeFormat(locale.value, { ...zone, ...intlHourCycle(hourCycle), ...(props.absolute ?? { dateStyle: "full", timeStyle: "short" }) }).format(at.value)
})
const iso = computed(() => (Number.isFinite(at.value) ? new Date(at.value).toISOString() : undefined))

const { host, tabindex, mark, ring } = useReadingMenu({
  menu: () => props.menu && !!iso.value,
  menuItems: () => props.menuItems,
  items: (b) => [
    b.copyItem(exact.value, b.labels.value.copyDate),
    b.copyItem(iso.value ?? "", b.labels.value.copyIso),
  ],
})

const ui = useUi<RelativeTimePart>("relativeTime", () => ({ root: "inline-flex whitespace-nowrap tabular-nums" }), () => props.ui)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <LpTooltip v-if="tooltip && exact" :content="exact">
    <!-- Focusable, so the exact date is reachable from the keyboard too; the
         tooltip is a description, the relative text stays the name. -->
    <time
      :datetime="iso"
      tabindex="0"
      :class="[rootClass, 'rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ring']"
      data-part="root" v-bind="rest"
      :data-lp-menu-host="mark"
      data-lp-relative-time
      @contextmenu="host.onContextMenu"
    >
      <LpRollingText :value="reading.text" align="start" />
      <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
    </time>
  </LpTooltip>
  <time
    v-else
    :datetime="iso"
    :title="exact || undefined"
    :class="[rootClass, ring]"
    :tabindex="tabindex"
    data-part="root"
    v-bind="rest"
    :data-lp-menu-host="mark"
    data-lp-relative-time
    @contextmenu="host.onContextMenu"
  >
    <LpRollingText :value="reading.text" align="start" />
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </time>
</template>
