<script lang="ts">
import type { LinkTarget } from "./link"
import type { TableRowMenuResult } from "./tableRowMenu"
import type { ToneName } from "./tone"

// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The time lanes' parts, for its `ui` prop, `lpConfig({ ui: { timeLanes } })` and `[data-part]` CSS. */
export type TimeLanesPart = "root" | "axis" | "mark" | "now" | "lanes" | "lane" | "name" | "label" | "note" | "track" | "gridline" | "nowLine" | "item" | "fill" | "itemLabel" | "tip" | "empty"

/** Something on a lane that takes time: a job, a booking, a shift, an outage. */
export interface TimeLaneItem {
  id: string | number
  label: string
  start: Date | string | number
  /** When it ends, or should. Without it the item is still going: it grows with the time and fades out past the present, since nobody knows where it stops. Equal to `start`, it is a moment. */
  end?: Date | string | number | null
  /** What else to say of it, in its tip. */
  note?: string
  /** A kit tone, or any CSS colour. */
  tone?: ToneName | (string & {})
  /**
   * `bar` (default) is a block with its name in it, `line` a thin quiet one
   * for what is over, `plan` a dashed line under its name for what is only
   * expected, `blocked` a hatched stretch nothing can take.
   */
  look?: "bar" | "line" | "plan" | "blocked"
  /** How much of a bar is filled, 0..1; `"time"` fills it by the clock. */
  progress?: number | "time"
  /** Where it leads. */
  href?: string
  to?: LinkTarget
}

/** One row: a machine, a room, a person, a team. */
export interface TimeLane {
  id: string | number
  label: string
  /** A second line under the name: what it is doing, why it is away. */
  note?: string
  /** A dot of this tone before the name. */
  tone?: ToneName | (string & {})
  /** An icon in place of the dot. */
  icon?: string
  items: TimeLaneItem[]
}

/** Wording of LpTimeLanes. */
export type TimeLanesLabels = {
  /** In place of the lanes when there are none. */
  empty: string
  loading: string
  /** An item with no end; `{time}` is when it began. */
  since: string
}
</script>

<script setup lang="ts">
/*
 * Rows on one time axis: what each machine, room or person is taken by, was,
 * and will be. A schedule of jobs, bookings, shifts, on-call hours, rollouts.
 *
 *   <LpTimeLanes :lanes="machines" :around="[-50 * MIN, 40 * MIN]" />
 *   <LpTimeLanes :lanes="rooms" :from="morning" :to="evening" gridlines @select="open" />
 *
 * - The window is `from` and `to`, or `around` now and moving with it. With
 *   neither it is what the items take up. The marks are round times in the
 *   app's zone, as many as there is room for.
 * - Items that overlap stand one under another and the lane grows by them.
 * - One Tab stop: the arrows walk the items of a lane, up and down go to the
 *   nearest one of the next. `v-model:active` is the item under the pointer or
 *   the focus, so a list beside it can light the same one, and be lit by it.
 * - `itemMenu` and `laneMenu` are the right-click (long-press, Shift+F10) menus
 *   of an item and of the rest of its lane. A lane with nothing on it has no
 *   Tab stop: give its menu a button in `#actions` too.
 * - By its own width: the names beside the lanes, or over them.
 */
import { computed, ref, useSlots, watchEffect } from "vue"
import { nodeWindow } from "../composables/realm"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import { useLabels, useLinkComponent } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useNow } from "../composables/useNow"
import { useResizeObserver } from "../composables/useResizeObserver"
import { intlHourCycle, useTimeConfig } from "../composables/useTimeConfig"
import { useUi, type UiOverrides } from "../composables/useUi"
import { resolveLink } from "./link"
import { resolveRowMenu } from "./tableRowMenu"
import LpIcon from "./LpIcon.vue"
import LpShift from "./LpShift.vue"
import LpSkeleton from "./LpSkeleton.vue"
import LpTooltip from "./LpTooltip.vue"
import { joinMenus } from "./menuText"
import { axisMarks, axisStep, itemSpan, stackItems } from "./timeLanes"
import { toEpoch } from "./timeSpan"
import { toneColor } from "./tone"

const props = withDefaults(
  defineProps<{
    lanes: TimeLane[]
    /** The left edge of the window. */
    from?: Date | string | number
    /** The right edge of the window. */
    to?: Date | string | number
    /** A window that moves with the time instead: ms before now (negative) and after it. */
    around?: [number, number]
    /** The line at the present moment; a time of the app's own (the server's, a recording's) in place of the clock; false for none. */
    now?: boolean | Date | string | number
    /** A faint line down the lanes at each mark of the axis. */
    gridlines?: boolean
    /** `compact` packs many lanes. */
    density?: "comfortable" | "compact"
    /** The names' column when they stand beside the lanes, any CSS width. */
    nameWidth?: string
    /** The lanes are on their way. */
    loading?: boolean
    /** Rows drawn while loading with no lanes yet. */
    skeletonLanes?: number
    locale?: string
    /** Names the whole for a screen reader. */
    label?: string
    labels?: Partial<TimeLanesLabels>
    /** Listening makes the items buttons (a prop, so the lanes can tell someone listens). */
    onSelect?: (item: TimeLaneItem, lane: TimeLane) => void
    /** An item's right-click menu: its items, or `{ title, subtitle, icon, items }`; headed by the item's name. A linked item gets the link's own ones first. */
    itemMenu?: (item: TimeLaneItem, lane: TimeLane) => TableRowMenuResult
    /** The right-click menu of the lane: its name, the free stretch of its track, and an item `itemMenu` says nothing of. */
    laneMenu?: (lane: TimeLane) => TableRowMenuResult
    /** Classes for the parts: root, axis, mark (a time on it), now (the present time on it), lanes, lane, name (the cell beside the track), label, note, track, gridline, nowLine, item, fill (the done part of a bar), itemLabel, tip, empty. */
    ui?: UiOverrides<TimeLanesPart>
  }>(),
  { now: true, density: "comfortable", skeletonLanes: 3 },
)
/** The id of the item under the pointer or the focus; set it to light one from outside. */
const active = defineModel<string | number | null>("active", { default: null })
defineSlots<{
  /** In place of a lane's name and note. */
  name?(props: { lane: TimeLane }): unknown
  /** At the end of a lane's name: a button, a badge. */
  actions?(props: { lane: TimeLane }): unknown
  /** What a bar holds in place of its name. `progress` is 0..1, or null. */
  item?(props: { item: TimeLaneItem; lane: TimeLane; progress: number | null; now: number }): unknown
  /** What the tip says in place of the name, the time and the note. */
  tip?(props: { item: TimeLaneItem; lane: TimeLane; range: string }): unknown
  empty?(): unknown
}>()
const slots = useSlots()

const text = useLabels<TimeLanesLabels>("timeLanes", { empty: "Nothing here yet", loading: "Loading", since: "since {time}" }, () => props.labels)
const locale = useLocale(() => props.locale)
const time = useTimeConfig()
const linkComponent = useLinkComponent()

const track = ref<HTMLElement | null>(null)
const width = ref(720)
useResizeObserver(track, (_, el) => void (width.value = (el as HTMLElement).clientWidth || width.value), { immediate: true })

/* The clock is read again only when the line would move by half a pixel. */
const clocked = computed(() => props.now === true || !!props.around || props.lanes.some((lane) => lane.items.some((item) => item.end == null || item.progress === "time")))
const given = computed(() => (typeof props.now === "boolean" ? NaN : toEpoch(props.now)))
const halfPixel = ref(1000)
const clock = useNow(() => clocked.value && !Number.isFinite(given.value), { nextIn: () => halfPixel.value, restartOn: halfPixel })
const now = computed(() => (Number.isFinite(given.value) ? given.value : clock.value))

const range = computed((): { from: number; to: number } => {
  if (props.around) return { from: now.value + props.around[0], to: now.value + props.around[1] }
  const spans = props.lanes.flatMap((lane) => lane.items.map((item) => itemSpan(item, now.value)))
  const known = (at: number, other: number) => (Number.isFinite(at) ? at : other)
  const from = known(toEpoch(props.from), spans.length ? Math.min(...spans.map((s) => s.start)) : now.value - 3_600_000)
  const to = known(toEpoch(props.to), spans.length ? Math.max(...spans.map((s) => s.end)) : now.value + 3_600_000)
  return { from, to: to > from ? to : from + 60_000 }
})
watchEffect(() => void (halfPixel.value = Math.round(Math.min(60_000, Math.max(250, (range.value.to - range.value.from) / width.value / 2)))))
const place = (at: number) => ((at - range.value.from) / (range.value.to - range.value.from)) * 100
const cut = (at: number) => Math.min(100, Math.max(0, place(at)))

const zone = computed(() => (time.value.zoned ? time.value.timeZone : undefined))
const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale.value, { ...options, ...(options.hour ? intlHourCycle(time.value.hourCycle) : {}), timeZone: zone.value })
const DAY = 86_400_000
const step = computed(() => axisStep(range.value.to - range.value.from, width.value))
const clockText = computed(() => format({ hour: "2-digit", minute: "2-digit", ...(step.value < 60_000 ? { second: "2-digit" } : {}) }))
const dayText = computed(() => format({ day: "numeric", month: "short" }))
const showNow = computed(() => props.now !== false && place(now.value) >= 0 && place(now.value) <= 100)
const marks = computed(() => {
  const at = axisMarks(range.value.from, range.value.to, step.value, zone.value, time.value.weekStart ?? 1)
  const midnight = new Set(step.value >= DAY ? [] : axisMarks(range.value.from, range.value.to, DAY, zone.value))
  return at.map((moment) => {
    const x = place(moment)
    const px = (x / 100) * width.value
    // Its words give way to the present time and to the ends of the axis; its line stays.
    const near = showNow.value && step.value < DAY && Math.abs(px - (place(now.value) / 100) * width.value) < 58
    return { moment, x, text: near || px < 20 || px > width.value - 20 ? "" : (step.value >= DAY || midnight.has(moment) ? dayText : clockText).value.format(moment) }
  })
})

/* "14:05 – 14:18", with the days when it does not stay within one. */
const sameDay = (a: number, b: number) => dayText.value.format(a) === dayText.value.format(b)
function rangeText(item: TimeLaneItem): string {
  const { start, end, open } = itemSpan(item, now.value)
  const near = sameDay(start, now.value) && sameDay(end, now.value)
  const words = format({ hour: "2-digit", minute: "2-digit", ...(near ? {} : { day: "numeric", month: "short" }) })
  if (open) return text.value.since.replace("{time}", words.format(start))
  return end > start ? words.formatRange(start, end) : words.format(start)
}

const rows = computed(() =>
  props.lanes.map((lane) => {
    const spans = lane.items.map((item) => itemSpan(item, now.value))
    const seen = lane.items.map((_, i) => i).filter((i) => spans[i]!.end >= range.value.from && spans[i]!.start <= range.value.to)
    const stack = stackItems(seen.map((i) => spans[i]!))
    const items = seen.map((i, n) => {
      const item = lane.items[i]!
      const { start, end, open } = spans[i]!
      const left = cut(start)
      const done = item.progress === "time" ? (end > start ? (now.value - start) / (end - start) : 1) : (item.progress ?? null)
      const progress = done === null ? null : Math.min(1, Math.max(0, done))
      // What is seen of a bar cut by the edge starts later than the bar does.
      const filled = progress === null ? 0 : cut(start + (end - start) * progress) - left
      const span = cut(end) - left
      const link = item.to != null || item.href != null ? resolveLink(linkComponent.value, item) : null
      return { item, open, look: item.look ?? "bar", left, span, progress, fill: span ? (filled / span) * 100 : 0, row: stack.rows[n]!, cutStart: start < range.value.from, cutEnd: end > range.value.to, color: item.tone ? toneColor(item.tone) : "var(--color-brand)", link }
    })
    return { lane, items, count: stack.count }
  }),
)
/* A lane without a mark still lines up with those that have one. */
const marked = computed(() => props.lanes.some((lane) => lane.tone || lane.icon))
const SIZE = { comfortable: { item: 32, gap: 6, pad: 9 }, compact: { item: 20, gap: 4, pad: 5 } }
const size = computed(() => SIZE[props.density])
const heightOf = (count: number) => count * size.value.item + (count - 1) * size.value.gap + size.value.pad * 2

/* One stop for Tab; the arrows walk. */
const root = ref<HTMLElement | null>(null)
const stop = ref<string | number | null>(null)
const walk = computed(() => rows.value.map((row) => [...row.items].sort((a, b) => a.left - b.left || a.row - b.row)))
const tabStop = computed(() => {
  const all = walk.value.flat()
  return (all.find((i) => i.item.id === stop.value) ?? all[0])?.item.id
})
function onKeydown(event: KeyboardEvent, id: string | number) {
  const lane = walk.value.findIndex((items) => items.some((i) => i.item.id === id))
  const items = walk.value[lane]
  if (!items || event.altKey || event.ctrlKey || event.metaKey) return
  const at = items.findIndex((i) => i.item.id === id)
  const forward = nodeWindow(root.value!).getComputedStyle(event.currentTarget as Element).direction === "rtl" ? "ArrowLeft" : "ArrowRight"
  const across = (by: 1 | -1) => {
    const middle = items[at]!.left + items[at]!.span / 2
    for (let i = lane + by; walk.value[i]; i += by) {
      const best = [...walk.value[i]!].sort((a, b) => Math.abs(a.left + a.span / 2 - middle) - Math.abs(b.left + b.span / 2 - middle))[0]
      if (best) return best
    }
  }
  let next
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = items[at + (event.key === forward ? 1 : -1)]
  else if (event.key === "ArrowDown" || event.key === "ArrowUp") next = across(event.key === "ArrowDown" ? 1 : -1)
  else if (event.key === "Home") next = items[0]
  else if (event.key === "End") next = items.at(-1)
  else return
  event.preventDefault()
  if (!next) return
  stop.value = next.item.id
  for (const el of root.value?.querySelectorAll<HTMLElement>("[data-item]") ?? []) if (el.dataset.item === String(next.item.id)) return el.focus()
}
/* Asked on the right-click itself; with nothing to offer it is left to the browser. */
const linked = (item: TimeLaneItem) => item.href != null || item.to != null
const menus = useMenuHost<{ el: Element; item?: TimeLaneItem; lane: TimeLane }>(
  (event) => {
    const el = event.target as Element
    const lane = props.lanes.find((one) => String(one.id) === el.closest<HTMLElement>("[data-lane]")?.dataset.lane)
    if (!lane) return null
    const hit = el.closest<HTMLElement>("[data-item]")
    const item = hit && lane.items.find((one) => String(one.id) === hit.dataset.item)
    if (item && (linked(item) || resolveRowMenu(props.itemMenu?.(item, lane)).items.length)) return { el: hit, item, lane }
    return resolveRowMenu(props.laneMenu?.(lane)).items.length ? { el, lane } : null
  },
  (items, { el, item, lane }) => {
    const menu = resolveRowMenu(item ? props.itemMenu?.(item, lane) : props.laneMenu?.(lane))
    return { title: (item ?? lane).label, subtitle: item && rangeText(item), ...menu, items: item && linked(item) ? joinMenus(items.anchorItems(el), menu.items) : menu.items }
  },
)

const leave = (id: string | number) => active.value === id && (active.value = null)

const ui = useUi<TimeLanesPart>(
  "timeLanes",
  () => ({
    root: "min-w-0 text-ink",
    axis: "relative h-9 text-xs text-muted",
    mark: "absolute top-2 -translate-x-1/2 whitespace-nowrap tabular-nums rtl:translate-x-1/2",
    now: "absolute top-1.5 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-2 py-0.5 font-medium tabular-nums text-surface rtl:translate-x-1/2",
    lanes: "m-0 list-none divide-y divide-line p-0",
    lane: "grid grid-cols-[minmax(0,1fr)] @max-xl:py-2 @xl:grid-cols-[var(--lp-lanes-name)_minmax(0,1fr)]",
    name: "flex min-w-0 items-center gap-2.5 self-center py-1 pe-4",
    label: "truncate text-sm font-medium leading-5",
    note: "truncate text-xs leading-4 text-muted",
    track: "relative min-w-0 transition-[height] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none",
    gridline: "pointer-events-none absolute -inset-y-px w-px bg-line",
    nowLine: "pointer-events-none absolute -inset-y-px z-10 w-px -translate-x-1/2 bg-ink/60 rtl:translate-x-1/2",
    item: "lp-lanes-item @container/item relative block size-full p-0 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-surface",
    fill: "absolute inset-y-0 start-0 transition-[width] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none",
    itemLabel: "relative hidden h-full min-w-0 items-center truncate px-2 text-xs font-medium @min-[2.75rem]/item:flex",
    tip: "flex max-w-64 flex-col gap-0.5",
    empty: "py-8 text-center text-sm text-muted",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div class="@container min-w-0">
    <div ref="root" :class="rootClass" role="group" :aria-label="label" :aria-busy="loading || undefined" :style="{ '--lp-lanes-name': nameWidth ?? '14rem' }" data-lp-time-lanes data-part="root" v-bind="rest">
      <span v-if="loading" class="sr-only">{{ text.loading }}</span>
      <LpShift>
        <div v-if="!lanes.length && !loading" :class="ui.empty" data-part="empty"><slot name="empty">{{ text.empty }}</slot></div>
        <template v-else>
          <div class="grid grid-cols-[minmax(0,1fr)] @xl:grid-cols-[var(--lp-lanes-name)_minmax(0,1fr)]" aria-hidden="true">
            <span class="hidden @xl:block" />
            <div ref="track" :class="ui.axis" data-part="axis">
              <template v-if="!loading || lanes.length">
                <template v-for="mark in marks" :key="mark.moment"><span v-if="mark.text" :class="ui.mark" :style="{ insetInlineStart: `${mark.x}%` }" data-part="mark">{{ mark.text }}</span></template>
                <span v-if="showNow && step < DAY" :class="ui.now" :style="{ insetInlineStart: `clamp(1.5rem, ${place(now)}%, 100% - 1.5rem)` }" data-part="now">{{ clockText.format(now) }}</span>
              </template>
            </div>
          </div>
          <ul v-if="loading" :class="ui.lanes" aria-hidden="true">
            <li v-for="n in lanes.length || skeletonLanes" :key="n" :class="ui.lane">
              <span :class="ui.name"><LpSkeleton class="h-4 w-28" /></span>
              <span class="flex items-center" :style="{ height: `${heightOf(1)}px` }"><LpSkeleton :style="{ height: `${size.item}px`, marginInlineStart: `${(n * 23) % 40}%`, width: `${26 + ((n * 17) % 30)}%` }" /></span>
            </li>
          </ul>
          <ul v-else :class="ui.lanes" :data-lp-menu-host="itemMenu || laneMenu ? '' : undefined" data-part="lanes" @contextmenu="menus.onContextMenu">
            <li v-for="{ lane, items, count } in rows" :key="lane.id" :class="ui.lane" :data-lane="lane.id" data-part="lane">
              <div :class="ui.name" data-part="name">
                <slot name="name" :lane="lane">
                  <LpIcon v-if="lane.icon" :name="lane.icon" class="size-4 shrink-0" :style="{ color: lane.tone ? toneColor(lane.tone) : undefined }" />
                  <span v-else-if="lane.tone" class="size-2 shrink-0 rounded-full transition-colors duration-(--duration-medium)" :style="{ background: toneColor(lane.tone) }" />
                  <span v-else-if="marked" class="w-2 shrink-0" />
                  <span class="min-w-0 flex-1">
                    <span class="block" :class="ui.label" data-part="label">{{ lane.label }}</span>
                    <span v-if="lane.note" class="block" :class="ui.note" :title="lane.note" data-part="note">{{ lane.note }}</span>
                  </span>
                </slot>
                <slot name="actions" :lane="lane" />
              </div>
              <div :class="ui.track" :style="{ height: `${heightOf(count)}px` }" data-part="track">
                <template v-if="gridlines"><span v-for="mark in marks" :key="mark.moment" :class="ui.gridline" :style="{ insetInlineStart: `${mark.x}%` }" data-part="gridline" /></template>
                <TransitionGroup enter-from-class="opacity-0" leave-to-class="opacity-0">
                  <span v-for="bar in items" :key="bar.item.id" class="lp-lanes-place absolute min-w-1" :style="{ insetInlineStart: `${bar.left}%`, width: `${bar.span}%`, top: `${size.pad + bar.row * (size.item + size.gap)}px`, height: `${size.item}px`, '--c': bar.color, '--rest': bar.open ? `${Math.max(0, Math.round((1 - (bar.left + bar.span) / 100) * width))}px` : undefined }"><LpTooltip follow-cursor :delay="120">
                    <template #content>
                      <span :class="ui.tip" data-part="tip"><slot name="tip" :item="bar.item" :lane="lane" :range="rangeText(bar.item)"><span class="font-medium">{{ bar.item.label }}</span><span class="tabular-nums opacity-75">{{ rangeText(bar.item) }}</span><span v-if="bar.item.note" class="opacity-75">{{ bar.item.note }}</span></slot></span>
                    </template>
                    <component
                      :is="bar.link?.is ?? (onSelect ? 'button' : 'span')"
                      v-bind="bar.link?.props"
                      :type="!bar.link && onSelect ? 'button' : undefined"
                      :role="bar.link || onSelect ? undefined : 'img'"
                      :class="[ui.item, bar.link || onSelect ? 'cursor-pointer' : 'cursor-default']"
                      :tabindex="bar.item.id === tabStop ? 0 : -1"
                      :aria-label="[bar.item.label, rangeText(bar.item), bar.item.note].filter(Boolean).join(', ')"
                      :data-item="bar.item.id"
                      :data-look="bar.look"
                      :data-active="active === bar.item.id ? '' : undefined"
                      :data-cut-start="bar.cutStart ? '' : undefined"
                      :data-cut-end="bar.cutEnd || bar.open ? '' : undefined"
                      :data-open="bar.open && !bar.cutEnd ? '' : undefined"
                      data-part="item"
                      @click="onSelect?.(bar.item, lane)"
                      @pointerenter="active = bar.item.id"
                      @pointerleave="leave(bar.item.id)"
                      @focus="stop = active = bar.item.id"
                      @blur="leave(bar.item.id)"
                      @keydown="onKeydown($event, bar.item.id)"
                    >
                      <span class="lp-lanes-shape">
                        <span v-if="bar.progress !== null && bar.look === 'bar'" :class="ui.fill" :style="{ width: `${bar.fill}%` }" data-part="fill" />
                        <span v-if="bar.look === 'bar' && (slots.item || density === 'comfortable')" :class="ui.itemLabel" data-part="itemLabel"><slot name="item" :item="bar.item" :lane="lane" :progress="bar.progress" :now="now"><span class="truncate">{{ bar.item.label }}</span></slot></span>
                      </span>
                      <span v-if="bar.look === 'plan' && density === 'comfortable'" class="absolute inset-x-0 bottom-1/2 hidden truncate pb-0.5 text-xs text-muted-strong @min-[2.75rem]/item:block">{{ bar.item.label }}</span>
                    </component>
                  </LpTooltip></span>
                </TransitionGroup>
                <span v-if="showNow" :class="ui.nowLine" :style="{ insetInlineStart: `${place(now)}%` }" data-part="nowLine" />
              </div>
            </li>
          </ul>
        </template>
      </LpShift>
      <LazyMenu v-if="menus.wanted.value" v-bind="menus.props" />
    </div>
  </div>
</template>

<style>
.lp-lanes-place { transition: opacity var(--duration-medium), top var(--duration-medium) var(--ease-emphasized); }
.lp-lanes-item { border-radius: var(--radius-inner); }
.lp-lanes-shape { position: absolute; inset: 0; overflow: hidden; border-radius: inherit; background: color-mix(in oklab, var(--c) 18%, transparent); transition: background-color var(--duration-fast); }
.lp-lanes-shape [data-part="fill"] { background: color-mix(in oklab, var(--c) 34%, transparent); }
.lp-lanes-item[data-active] .lp-lanes-shape { background: color-mix(in oklab, var(--c) 30%, transparent); }
.lp-lanes-item[data-cut-start] { border-start-start-radius: 0; border-end-start-radius: 0; }
.lp-lanes-item[data-cut-end] { border-start-end-radius: 0; border-end-end-radius: 0; }
.lp-lanes-item[data-look="line"] .lp-lanes-shape { inset-block: calc(50% - 2px); border-radius: 2px; background: color-mix(in oklab, var(--c) 60%, transparent); }
.lp-lanes-item[data-look="line"][data-active] .lp-lanes-shape { background: var(--c); }
.lp-lanes-item[data-look="plan"] .lp-lanes-shape { inset-block: calc(50% - 1px) auto; height: 0; border-radius: 0; border-top: 2px dashed color-mix(in oklab, var(--c) 65%, transparent); background: none; }
.lp-lanes-item[data-look="plan"][data-active] .lp-lanes-shape { border-color: var(--c); }
/* A drawn tile, not a repeating gradient: Firefox drew two strokes of that across a long bar. */
.lp-lanes-item[data-look="blocked"] { --hatch: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='11' height='11'%3E%3Cpath d='M-1 12 12-1M-2 2 2-2M9 13l4-4' stroke='%23000' stroke-width='1.5'/%3E%3C/svg%3E"); }
.lp-lanes-item[data-look="blocked"] .lp-lanes-shape { background: color-mix(in oklab, var(--c) 45%, transparent); -webkit-mask: var(--hatch); mask: var(--hatch); }
/* Still going, and nobody said until when: cut square at the present it looked finished. */
.lp-lanes-item[data-open]:is([data-look="bar"], [data-look="blocked"])::after { content: ""; position: absolute; inset-block: 0; inset-inline-start: 100%; width: min(4rem, var(--rest)); pointer-events: none; background: color-mix(in oklab, var(--c) 18%, transparent); -webkit-mask-image: linear-gradient(to right, #000, transparent); mask-image: linear-gradient(to right, #000, transparent); transition: background-color var(--duration-fast); }
.lp-lanes-item[data-open][data-look="bar"][data-active]::after { background: color-mix(in oklab, var(--c) 30%, transparent); }
.lp-lanes-item[data-open][data-look="blocked"]::after { background: color-mix(in oklab, var(--c) 45%, transparent); -webkit-mask-image: var(--hatch), linear-gradient(to right, #000, transparent); mask-image: var(--hatch), linear-gradient(to right, #000, transparent); -webkit-mask-composite: source-in; mask-composite: intersect; }
[dir="rtl"] .lp-lanes-item[data-open][data-look="bar"]::after { -webkit-mask-image: linear-gradient(to left, #000, transparent); mask-image: linear-gradient(to left, #000, transparent); }
[dir="rtl"] .lp-lanes-item[data-open][data-look="blocked"]::after { -webkit-mask-image: var(--hatch), linear-gradient(to left, #000, transparent); mask-image: var(--hatch), linear-gradient(to left, #000, transparent); }
@media (prefers-reduced-motion: reduce) { .lp-lanes-place, .lp-lanes-shape { transition: none; } }
</style>
