<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }
export type { UptimeEvent, UptimeSegment, UptimeStatus } from "./uptimeBar"

/** The uptime bar's parts, for its `ui` prop, `lpConfig({ ui: { uptimeBar } })` and `[data-part]` CSS. */
export type UptimeBarPart = "root" | "title" | "bar" | "slot" | "mark" | "tip" | "footer" | "start" | "end" | "rule" | "uptime"
</script>

<script setup lang="ts">
import { computed, ref } from "vue"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus } from "./menuText"
import LpCollapse from "./LpCollapse.vue"
import LpNumberFlow from "./LpNumberFlow.vue"
import LpRollingText from "./LpRollingText.vue"
import LpShift from "./LpShift.vue"
import LpSkeleton from "./LpSkeleton.vue"
import LpSwap from "./LpSwap.vue"
import LpTooltip from "./LpTooltip.vue"
import { TONES } from "./tone"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useLabels } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { DEFAULT_UNIT_LABELS, formatTime, toEpoch, type TimeUnitLabels } from "./timeSpan"
import { UPTIME_SEVERITY, uptimeFigure, uptimeRange, uptimeShare, type UptimeSegment, type UptimeStatus } from "./uptimeBar"


/** Wording of the uptime bar: one name per status, plus its own states. */
export type UptimeBarLabels = Record<UptimeStatus | "empty" | "loading" | "uptime", string>

const props = withDefaults(
  defineProps<{
    /** Oldest → newest. Each entry is one slice of the timeline. */
    segments: UptimeSegment[]
    /** Caption shown under the left edge (oldest point). */
    startLabel?: string
    /** Caption shown under the right edge (newest point). */
    endLabel?: string
    /** Show the computed uptime % above the bar. */
    showUptime?: boolean
    /**
     * The uptime figure, when the app has a more exact one than the slices
     * (a server that counted every minute). Otherwise it is worked out from
     * the slices: their `durations`, else their spans, else their count.
     */
    uptime?: number | null
    locale?: string
    /** Override the headline shown next to the uptime %. */
    title?: string
    /**
     * Per-status colours. Any CSS colour (hex, rgb, `var(--token)`). Unset
     * statuses fall back to the theme tokens below. Pass e.g.
     * `{ degraded: '#ffb84d' }` to recolour just one state.
     */
    colors?: Partial<Record<UptimeStatus, string>>
    /** Status names, for the tooltip and screen readers. */
    labels?: Partial<UptimeBarLabels>
    /**
     * The history is on its way. The row of ticks pulses in place of the
     * slices (as many as `segments` already holds, else `skeletonSlices`) at
     * the bar's own height, and the uptime figure waits as a block; the
     * captions stay, so nothing around the bar moves when the data lands.
     */
    loading?: boolean
    /** Ticks drawn while loading with no segments yet. */
    skeletonSlices?: number
    /**
     * Classes per part: root, title, bar (the row of slices), slot (a slice's
     * button), mark (its coloured tick), tip (the tooltip's readout), footer
     * (the dates line), start and end (its dates), rule (the lines between),
     * uptime (the figure).
     */
    ui?: UiOverrides<UptimeBarPart>
    /**
     * Right-click menu (on the bar, or Shift+F10 on a focused slice): Copy
     * uptime; over a slice, Copy (its status and dates), Open day and Open
     * incident when listened to; then `menuItems`. Default on; false leaves
     * the browser's own.
     */
    menu?: boolean
    /** The app's actions, below the built-ins. */
    menuItems?: ContextMenuItemDef[]
    /** Listening offers Open day on a slice's menu (a prop, so the bar can tell someone listens). */
    onOpenDay?: (segment: UptimeSegment, index: number) => void
    /** Listening offers Open incident on a slice that was not operational or has events. */
    onOpenIncident?: (segment: UptimeSegment, index: number) => void
  }>(),
  { showUptime: true, loading: false, skeletonSlices: 45, menu: true },
)

/*
 * Green for healthy, and at full strength — the convention every status page
 * shares, so a wall of green reads instantly as "fine" and the eye only has to
 * find the slices that are not green. (Dimming the healthy days was tried and
 * made the whole row look faded rather than calm.)
 */
const defaultColor: Record<UptimeStatus, string> = {
  operational: TONES.success.color,
  degraded: TONES.warning.color,
  down: TONES.danger.color,
  maintenance: TONES.brand.color,
  empty: TONES.neutral.soft,
}

/* Only "no data yet" is held back; a real reading is always full strength. */
const opacityFor = (status: UptimeStatus): number =>
  status === "empty" ? 0.4 : 1

const colorFor = (status: UptimeStatus): string =>
  props.colors?.[status] ?? defaultColor[status]

const statusLabel = useLabels<UptimeBarLabels>(
  "uptimeBar",
  {
    operational: "Operational",
    degraded: "Degraded",
    down: "Down",
    maintenance: "Maintenance",
    empty: "No data",
    loading: "Loading",
    uptime: "uptime",
  },
  () => props.labels,
)

const skeletonCount = computed(() => props.segments.length || props.skeletonSlices)

const locale = useLocale(() => props.locale)
const units = useLabels<TimeUnitLabels>("time", DEFAULT_UNIT_LABELS)

const uptimePct = computed(() => (props.uptime ?? null) !== null ? props.uptime! : uptimeShare(props.segments))

/*
 * The gap is drawn INSIDE each slice, not between slices.
 *
 * A flex `gap` looked right and measured wrong: the slices divide a fractional
 * remainder, so each one's edges land on a different side of a device pixel and
 * a single 2.59px gap was painted as a mix of 2px and 3px down the row — the
 * bar kept losing its rhythm no matter what the gap was set to, including a
 * whole number of pixels.
 *
 * Giving every slice the same full share and inset-ing its paint by a
 * percentage of that share moves the rounding INTO a mark that is uniform by
 * construction: whatever each slot rounds to, the visible bar and the space
 * beside it round with it, together.
 */

/** Slice width as a fraction of its slot; the remainder is the gap. Mirrored by
 *  `.lp-uptime__mark` in the stylesheet, which owns the resting state. */
const MARK_WIDTH = 0.64

const hovered = ref<number | null>(null)

/* Sticky-ish read of the hovered slice, so the panel has content to show while
   it is closing rather than emptying first. */
const tip = computed(() => {
  const i = hovered.value
  if (i == null) return null
  const seg = props.segments[i]
  if (!seg) return null
  return {
    status: seg.status,
    text: seg.label ?? statusLabel.value[seg.status],
    range: seg.start !== undefined ? uptimeRange(seg.start, seg.end, locale.value) : "",
    parts: UPTIME_SEVERITY.filter((st) => (seg.durations?.[st] ?? 0) > 0).map((st) => ({
      status: st,
      text: statusLabel.value[st],
      time: formatTime(seg.durations![st]!, "units", units.value, 2),
    })),
    events: (seg.events ?? []).slice(0, 4).map((e) => ({
      status: e.status ?? seg.status,
      text: e.text,
      at: e.at !== undefined && Number.isFinite(toEpoch(e.at))
        ? new Intl.DateTimeFormat(locale.value, { hour: "2-digit", minute: "2-digit" }).format(toEpoch(e.at))
        : "",
    })),
    more: Math.max(0, (seg.events?.length ?? 0) - 4),
  }
})

/*
 * One Tab stop for the whole bar, arrows to walk it. A quarter's worth of
 * slices as separate stops made the bar ninety Tab presses to get past.
 */
const focusIndex = ref(-1)
const slots = ref<HTMLElement[]>([])
const tabStop = computed(() =>
  focusIndex.value >= 0 && focusIndex.value < props.segments.length
    ? focusIndex.value
    : props.segments.length - 1,
)

function onSlotKeydown(e: KeyboardEvent, i: number) {
  const last = props.segments.length - 1
  const next =
    e.key === "ArrowRight" ? Math.min(last, i + 1)
    : e.key === "ArrowLeft" ? Math.max(0, i - 1)
    : e.key === "Home" ? 0
    : e.key === "End" ? last
    : -1
  if (next < 0) return
  e.preventDefault()
  focusIndex.value = next
  slots.value[next]?.focus()
}

const figure = computed(() => (uptimePct.value == null ? null : uptimeFigure(uptimePct.value)))

// The bar sets its own gap between the strip and its caption, which a compact status row has to close.
const ui = useUi<UptimeBarPart>(
  "uptimeBar",
  () => ({
    root: "flex flex-col gap-1.5",
    title: "font-medium text-ink",
    bar: "lp-uptime flex h-[34px] items-stretch",
    slot: "lp-uptime__slot min-w-0 flex-1 outline-none focus-visible:ring-2 focus-visible:ring-ring",
    mark: "lp-uptime__mark block h-full rounded-[1px] transition-[opacity,scale] duration-[var(--duration-fast)] motion-reduce:transition-none",
    tip: "flex min-w-36 flex-col gap-1",
    footer: "flex items-center gap-2 text-xs text-muted",
    start: "shrink-0",
    end: "shrink-0",
    rule: "h-px flex-1 bg-line",
    uptime: "shrink-0 text-muted-strong",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

/* The slice a right-click (or Shift+F10 on a focused slice) is about, -1 for the bar as a whole. */
const host = useMenuHost<number>(
  (event) => {
    const slot = (event.target as Element | null)?.closest?.("[data-part=slot]")
    return slot ? slots.value.indexOf(slot as HTMLElement) : -1
  },
  (b, i) => {
    const t = b.labels.value
    const seg = props.segments[i]
    const own: ContextMenuItemDef[] = []
    if (seg) {
      const range = seg.start !== undefined ? uptimeRange(seg.start, seg.end, locale.value) : ""
      own.push(b.copyItem([seg.label ?? statusLabel.value[seg.status], range].filter(Boolean).join(", ")))
      if (props.onOpenDay) own.push({ label: t.openDay, icon: "lucide:calendar", onSelect: () => props.onOpenDay?.(seg, i) })
      if (props.onOpenIncident && (seg.status === "down" || seg.status === "degraded" || seg.events?.length)) {
        own.push({ label: t.openIncident, icon: "lucide:triangle-alert", onSelect: () => props.onOpenIncident?.(seg, i) })
      }
    }
    const pct = figure.value ? `${new Intl.NumberFormat(locale.value, { minimumFractionDigits: figure.value.decimals, maximumFractionDigits: figure.value.decimals }).format(figure.value.value)}%` : ""
    return {
      title: seg ? (seg.start !== undefined ? uptimeRange(seg.start, seg.end, locale.value) : statusLabel.value[seg.status]) : props.title,
      items: joinMenus(own, [b.copyItem(pct, t.copyUptime)], props.menuItems),
    }
  },
  { enabled: () => props.menu && !props.loading },
)
</script>

<template>
  <div
    :class="rootClass"
    :aria-busy="loading || undefined"
    :data-lp-menu-host="menu ? '' : undefined"
    v-bind="rest"
    data-lp-uptime-bar
    data-part="root"
    @contextmenu="host.onContextMenu">
    <span v-if="loading" class="sr-only">{{ statusLabel.loading }}</span>
    <div v-if="title" class="text-xs">
      <span :class="ui.title" data-part="title">{{ title }}</span>
    </div>

    <!--
      One tooltip for the whole bar, following the pointer, rather than one per
      slice. At sixty slices a few pixels wide, a tip anchored to each would
      jump from box to box as the pointer travelled; following it reads as a
      single readout being scrubbed along the timeline. It also means the kit's
      tooltip is used here rather than a second, hand-wired copy of reka.
    -->
    <!-- Both states are the bar's 34px, so the swap only fades; LpSwap is
         still what plays it, for the same entrance as every other placeholder. -->
    <LpSwap :swap-key="loading ? 'loading' : 'bar'">
    <!-- The same slot-and-mark geometry as the real bar (`.lp-uptime__mark`
         narrows each one), so the ticks sit exactly where the slices will. -->
    <LpSkeleton
      v-if="loading"
      class="lp-uptime flex h-[34px] items-stretch"
    >
      <span v-for="n in skeletonCount" :key="n" class="min-w-0 flex-1">
        <span class="lp-uptime__mark lp-skeleton-item block h-full rounded-[1px] bg-surface-soft" />
      </span>
    </LpSkeleton>
    <LpTooltip v-else :delay="80" follow-cursor side="top" :disabled="hovered === null">
      <template #content>
        <LpShift v-if="tip" axis="both" class="flex">
          <span :class="ui.tip" data-part="tip">
            <span class="flex items-center gap-1.5">
              <span
                class="size-1.5 shrink-0 rounded-full transition-colors duration-[var(--duration-fast)]"
                :style="{ backgroundColor: colorFor(tip.status) }"
              />
              <LpRollingText :value="tip.text" :duration="180" align="start" class="font-medium" />
            </span>
            <LpRollingText v-if="tip.range" :value="tip.range" :duration="180" align="start" class="text-[0.7rem] opacity-70 tabular-nums" />
            <span v-if="tip.parts.length > 1 || (tip.parts.length === 1 && tip.parts[0].status !== tip.status)" class="mt-0.5 flex flex-col gap-0.5">
              <span v-for="part in tip.parts" :key="part.status" class="flex items-center gap-1.5 tabular-nums">
                <span class="size-1.5 shrink-0 rounded-full" :style="{ backgroundColor: colorFor(part.status) }" />
                <span class="flex-1">{{ part.text }}</span>
                <LpRollingText :value="part.time" :duration="180" align="end" class="opacity-80" />
              </span>
            </span>
            <span v-if="tip.events.length" class="mt-0.5 flex flex-col gap-0.5 border-t border-current/15 pt-1">
              <span v-for="(event, n) in tip.events" :key="n" class="flex items-baseline gap-1.5">
                <LpRollingText v-if="event.at" :value="event.at" :duration="180" align="start" class="shrink-0 tabular-nums opacity-70" />
                <LpRollingText :value="event.text" :duration="180" align="start" wrap />
              </span>
              <span v-if="tip.more" class="opacity-70">+{{ tip.more }}</span>
            </span>
          </span>
        </LpShift>
      </template>

      <!--
        Mark-to-gap is a RATIO, not a pixel count. The reference bar is ~800px
        wide and can spare 3.6px between 5.4px marks; the same 3px inside a
        384px card left the marks thinner than the spaces between them. The gap
        is therefore derived from how many slices are being drawn, and clamped
        so a year's worth doesn't lose its gaps and a week's doesn't grow
        canyons.
      -->
      <div :class="ui.bar" data-part="bar" @pointerleave="hovered = null">
        <button
          v-for="(seg, i) in segments"
          :key="i"
          ref="slots"
          type="button"
          :class="ui.slot"
          data-part="slot"
          :tabindex="i === tabStop ? 0 : -1"
          :aria-label="[seg.label ?? statusLabel[seg.status], seg.start !== undefined ? uptimeRange(seg.start, seg.end, locale) : ''].filter(Boolean).join(', ')"
          @pointerenter="hovered = i"
          @focus="focusIndex = i; hovered = i"
          @blur="hovered === i && (hovered = null)"
          @keydown="onSlotKeydown($event, i)"
        >
          <span
            :class="ui.mark"
            data-part="mark"
            :style="{
              backgroundColor: colorFor(seg.status),
              opacity: hovered === i ? 1 : opacityFor(seg.status),
              // Both axes every time: the x factor is what holds the gap open
              // (see the stylesheet), so a hover that set only y would widen
              // the slice into its neighbours' spacing.
              scale: hovered === i ? `${MARK_WIDTH} 1.12` : undefined,
            }"
          />
        </button>
      </div>
    </LpTooltip>
    </LpSwap>

    <!--
      The figure sits BETWEEN the two dates rather than above the bar: it is a
      summary of exactly the span they bracket, and the rules on either side say
      so. This is the arrangement status pages settled on, and it also frees the
      top line to be nothing but the component's name.
    -->
    <!-- The footer folds away and back when its last piece goes or comes,
         taking the root's gap above it along (pulled back by the negative margin). -->
    <LpCollapse :open="!!(startLabel || endLabel || showUptime)" class="-mt-1.5">
    <div class="pt-1.5">
    <div
      :class="ui.footer"
      data-part="footer"
    >
      <span :class="ui.start" data-part="start">{{ startLabel }}</span>
      <span :class="ui.rule" data-part="rule" />
      <!-- The figure folds sideways with `showUptime`; the rules widen to fill. -->
      <LpCollapse :open="showUptime" axis="width" class="-ms-2 flex shrink-0">
      <span class="flex shrink-0 whitespace-nowrap ps-2">
      <span :class="ui.uptime" data-part="uptime">
        <LpSkeleton
          v-if="loading"
          class="inline-block h-[0.9em] w-8 align-middle"
        />
        <LpNumberFlow
          v-else-if="figure"
          :value="figure.value"
          :decimals="figure.decimals"
          grouped
          suffix="%"
        />
        <template v-else>—</template>
        <span class="ml-1 text-muted">{{ statusLabel.uptime }}</span>
      </span>
      </span>
      </LpCollapse>
      <span :class="ui.rule" data-part="rule" />
      <span :class="ui.end" data-part="end">{{ endLabel }}</span>
    </div>
    </div>
    </LpCollapse>
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </div>
</template>


<style>
/*
 * The slot is the full share of the row; the mark inside it is narrowed to a
 * FRACTION of that share, which is what produces the space between days.
 * Because the inset scales with the slot, the mark-to-gap ratio holds at any
 * width and any number of slices, and both round to device pixels together
 * instead of drifting apart.
 *
 * A horizontal scale, not padding. Percentage padding resolves against the
 * PARENT's width, never the element's own — so `padding-inline: 18%` on a slot
 * of a 384px bar asked for 69px of padding on each side of a 3.2px slice. The
 * marks collapsed to zero width and the bar vanished, while flex stretched the
 * slots to fit the padding. `scale` is one of the few things that is genuinely
 * relative to the box itself.
 */
.lp-uptime__mark {
  scale: 0.64 1;
}
</style>
