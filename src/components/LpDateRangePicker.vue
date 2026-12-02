<script lang="ts">
import type { PickerFieldPart } from "./calendar"

export default { inheritAttrs: false }

/** The date range picker's parts, for its `ui` prop, `lpConfig({ ui: { dateRangePicker } })` and `[data-part]` CSS. */
export type DateRangePickerPart = PickerFieldPart | "calendar" | "times" | "timeIcon" | "timeField" | "separator"
</script>

<script setup lang="ts">
/*
 * Range field + popover: presets on one side, a range calendar on the other.
 * The model is `{ start, end }` of ISO days, like LpDatePicker's single day.
 * Picking the second end or a preset fills the field and closes the popover.
 * Two months sit side by side where there is room, one on a phone.
 *
 * With `time`, each end carries a minute too ("YYYY-MM-DDTHH:mm"): a row of
 * two time fields sits under the calendar, picking days keeps the times
 * already set (the start defaults to 00:00, the end to 23:59), and the field
 * shows both. For log and metric queries, ban windows, maintenance slots.
 */
import FieldWrapper from "./FieldWrapper.vue"
import { computed, ref, useAttrs } from "vue"
import LpIcon from "./LpIcon.vue"
import LpTimeField from "./LpTimeField.vue"
import { useOwnField } from "../composables/useField"
import { useLocale } from "../composables/useLocale"
import { useLabels } from "../composables/useLpConfig"
import { useMediaQuery } from "../composables/useMediaQuery"
import {
  allowedRange,
  type DateRange,
  type DateRangePreset,
  defaultRangePresets,
  formatRange,
  normalizeRange,
  sameRange,
} from "./dateRange"
import { pickerFieldUi, useCloseAfterPick, type CalendarLabels, type PickerFieldProps } from "./calendar"
import { useUi, type UiOverrides } from "../composables/useUi"
import PickerField from "./PickerField.vue"
import LpRangeCalendar, { type RangeChange } from "./LpRangeCalendar.vue"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

export interface DateRangePickerLabels extends Record<string, string> {
  placeholder: string
  clear: string
  presets: string
  today: string
  last7: string
  last30: string
  thisMonth: string
  lastMonth: string
  /** The time fields' names, with `time`. */
  startTime: string
  endTime: string
}

const props = withDefaults(
  defineProps<PickerFieldProps & {
    /** Selected range (v-model). */
    modelValue?: DateRange
    placeholder?: string
    min?: string
    max?: string
    isDisabled?: (iso: string) => boolean
    isDateUnavailable?: (iso: string) => boolean
    /** Longest allowed range, in days. */
    maximumDays?: number
    /** Shortcut ranges; an empty list hides them. Defaults to the built-in set. */
    presets?: DateRangePreset[]
    /** Intl format for the displayed ends. */
    format?: Intl.DateTimeFormatOptions
    /**
     * The picker's own text, plus `previous` / `next` handed on to the
     * calendar inside (whose app-wide scope is "rangeCalendar").
     */
    labels?: Partial<DateRangePickerLabels & CalendarLabels>
    /** Each end carries a time of day too. */
    time?: boolean
    /**
     * Class overrides per part: root (the field box), trigger (the button that opens
     * it), icon, value (the shown date), chevron, panel (the popover), presets (the
     * shortcut list), preset (one shortcut), clear (the clear button), calendar
     * (the calendar inside), times (the time row), timeIcon, timeField (each of the two time inputs), separator (the dash between them).
     */
    ui?: UiOverrides<DateRangePickerPart>
  }>(),
  { size: "md", time: false, menu: true },
)

const emit = defineEmits<{
  (e: "update:modelValue", value: DateRange | undefined): void
  (e: "blur", event: FocusEvent): void
}>()

const ui = useUi<DateRangePickerPart>(
  "dateRangePicker",
  () => ({
    ...pickerFieldUi(props.size, "sm:w-40"),
    calendar: "border-0 bg-transparent",
    times: "flex items-center gap-2 border-t border-line px-3 py-2",
    timeIcon: "shrink-0 text-muted",
    timeField: "flex-1",
    separator: "text-muted",
  }),
  () => props.ui,
)
const text = useLabels<DateRangePickerLabels>(
  "dateRangePicker",
  {
    placeholder: "Pick a date range",
    clear: "Clear",
    presets: "Presets",
    today: "Today",
    last7: "Last 7 days",
    last30: "Last 30 days",
    thisMonth: "This month",
    lastMonth: "Last month",
    startTime: "Start time",
    endTime: "End time",
  },
  () => props.labels,
)

/** Open from the app as well (v-model:open): a shortcut, a "pick dates" step that opens it for the person. */
const open = defineModel<boolean>("open", { default: false })
const closeAfterPick = useCloseAfterPick(open)
/* The day halves, which the calendar and presets work on; the minutes ride beside them. */
const dayOf = (v?: string) => (v ?? "").slice(0, 10)
const minuteOf = (v: string | undefined, fallback: string) => {
  const at = (v ?? "").slice(11, 16)
  return /^\d{2}:\d{2}$/.test(at) ? at : fallback
}
const value = computed(() => normalizeRange(props.modelValue ? { start: dayOf(props.modelValue.start), end: dayOf(props.modelValue.end) } : undefined))
const startMinute = computed(() => minuteOf(props.modelValue?.start, "00:00"))
const endMinute = computed(() => minuteOf(props.modelValue?.end, "23:59"))
const locale = useLocale(() => props.locale)
const display = computed(() => {
  if (!value.value) return ""
  if (!props.time) return formatRange(value.value, locale.value, props.format)
  const day = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number)
    return new Intl.DateTimeFormat(locale.value, props.format ?? { day: "numeric", month: "short" }).format(new Date(y!, m! - 1, d!))
  }
  return `${day(value.value.start)} ${startMinute.value} – ${day(value.value.end)} ${endMinute.value}`
})
const withTimes = (range: DateRange, start = startMinute.value, end = endMinute.value): DateRange =>
  props.time ? { start: `${range.start}T${start}`, end: `${range.end}T${end}` } : range

const presetList = computed<DateRangePreset[]>(() => {
  return props.presets ?? defaultRangePresets(text.value)
})

/*
 * A range picked on the calendar keeps the popover open: the field already
 * shows it, and the user can still pull either end before clicking away.
 * Closing on the second click left no moment to adjust. A preset is a whole
 * answer, so it closes.
 */
function pick(range: DateRange | undefined, change?: RangeChange) {
  emit("update:modelValue", range && withTimes(range))
  // With time, the popover stays for the time row; a preset (or the calendar menu's week or month) is still a whole answer.
  if ((!change || change.via === "menu") && !props.time) closeAfterPick()
}
function onTime(which: "start" | "end", at: string | undefined) {
  if (!value.value) return
  let start = which === "start" ? at || "00:00" : startMinute.value
  let end = which === "end" ? at || "23:59" : endMinute.value
  // One day, the end before the start: the edited end moves with the other, never an inverted window.
  if (value.value.start === value.value.end && end < start) {
    if (which === "start") end = start
    else start = end
  }
  emit("update:modelValue", withTimes(value.value, start, end))
}

const rules = computed(() => ({
  min: props.min,
  max: props.max,
  isDisabled: props.isDisabled,
  isDateUnavailable: props.isDateUnavailable,
  maximumDays: props.maximumDays,
}))

function pickPreset(preset: DateRangePreset) {
  const range = allowedRange(preset.range(), rules.value)
  if (!range) return
  pick(range)
  // A preset is a whole answer, with time too.
  closeAfterPick()
}

function presetFits(preset: DateRangePreset): boolean {
  return !!allowedRange(preset.range(), rules.value)
}

const wide = useMediaQuery("(min-width: 640px)")

const attrs = useAttrs()
const { field, wrapper, controlAttrs } = useOwnField(() => ({ error: props.error, invalid: props.invalid, disabled: props.disabled }))
const showClear = computed(() => props.clearable && !!value.value && !field.value.disabled)

const presetOptions = computed(() => presetList.value.map((preset) => ({
  label: preset.label,
  disabled: !presetFits(preset),
  selected: sameRange(value.value, preset.range()),
  select: () => pickPreset(preset),
})))

function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  const l = m.labels.value
  const presets = presetOptions.value
  return [
    ...(presets.length
      ? [{ label: l.presets, icon: "lucide:calendar-range", children: presets.map((p) => ({ label: p.label, disabled: p.disabled, selected: p.selected, onSelect: p.select })) }]
      : []),
    { ...m.copyItem(display.value), disabled: !display.value },
    ...(props.clearable ? [m.clearItem(() => emit("update:modelValue", undefined), !value.value)] : []),
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu && !field.value.disabled) ? target : null
  },
  (m) => joinMenus(menuFor(m), props.menuItems),
)
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <PickerField
    v-bind="controlAttrs"
    v-model:open="open"
    :field="field"
    :display="display"
    :placeholder="placeholder || text.placeholder"
    icon="lucide:calendar-range"
    :ui="ui"
    marker="date-range-picker"
    :clearable="showClear"
    :clear-label="text.clear"
    :presets-label="text.presets"
    :presets="presetOptions"
    @clear="emit('update:modelValue', undefined)"
    @blur="emit('blur', $event)"
    @menu="menuHost.onContextMenu"
  >
    <template #menu><LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" /></template>
    <LpRangeCalendar
      :model-value="value"
      :min="min"
      :max="max"
      :is-disabled="isDisabled"
      :is-date-unavailable="isDateUnavailable"
      :maximum-days="maximumDays"
      :months="wide ? 2 : 1"
      :locale="locale"
      :labels="labels"
      :class="ui.calendar"
      data-part="calendar"
      @update:model-value="pick"
    />
    <div v-if="time" :class="ui.times" data-part="times">
      <LpIcon name="lucide:clock" :size="15" :class="ui.timeIcon" data-part="timeIcon" />
      <LpTimeField :model-value="startMinute" :disabled="!value" :icon="false" :locale="locale" size="sm" :class="ui.timeField" data-part="timeField" :aria-label="text.startTime" @update:model-value="(at) => onTime('start', at)" />
      <span :class="ui.separator" data-part="separator">–</span>
      <LpTimeField :model-value="endMinute" :disabled="!value" :icon="false" :locale="locale" size="sm" :class="ui.timeField" data-part="timeField" :aria-label="text.endTime" @update:model-value="(at) => onTime('end', at)" />
    </div>
  </PickerField>
  </FieldWrapper>
</template>
