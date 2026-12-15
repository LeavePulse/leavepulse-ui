<script lang="ts">
import type { PickerFieldPart } from "./calendar"
export default { inheritAttrs: false }

/** The date picker's parts, for its `ui` prop, `lpConfig({ ui: { datePicker } })` and `[data-part]` CSS. */
export type DatePickerPart = PickerFieldPart | "calendar" | "times" | "timeIcon" | "timeField" | "done"

export interface DatePickerLabels extends Record<string, string> {
  placeholder: string
  clear: string
  done: string
  presets: string
  today: string
  tomorrow: string
  inWeek: string
}
</script>

<script setup lang="ts">
/*
 * Date field + calendar popover. The model is an ISO date string ("YYYY-MM-DD",
 * v-model), same as LpCalendar (which it embeds). The trigger shows a formatted
 * date; picking a day fills the field and closes the popover. Clearable, with
 * min/max + isDisabled forwarded to the calendar. Themed like the other inputs.
 *
 * With `time`, the model carries a minute too ("YYYY-MM-DDTHH:mm") and the
 * popover grows a time row (LpTimeField) under the calendar. Anything that
 * needs a moment rather than a day — an expiry, a scheduled start — would
 * otherwise fall back to a native `datetime-local`, which the browser paints in
 * its own locale and chrome, breaking the form it sits in. Picking a day keeps the time already
 * chosen (default `defaultTime`), so the popover closes on the first click for
 * the common case.
 *
 * It takes the same core props as LpDateRangePicker (locale, unavailable days,
 * presets, labels); presets here are single days ("Today", "Tomorrow", "In a
 * week") and, unlike the range picker's, are opt-in, so forms that already use
 * the picker keep the plain calendar they were laid out around.
 */
import FieldWrapper from "./FieldWrapper.vue"
import { computed, ref, useAttrs } from "vue"
import { useOwnField } from "../composables/useField"
import { useLocale } from "../composables/useLocale"
import { useTimeConfig } from "../composables/useTimeConfig"
import { useLabels } from "../composables/useLpConfig"
import { pickerFieldUi, useCloseAfterPick, type CalendarLabels, type PickerFieldProps } from "./calendar"
import { useUi, type UiOverrides } from "../composables/useUi"
import { type DatePreset, dayAllowed, dayFromText, defaultDatePresets, todayIso } from "./dateRange"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpCalendar from "./LpCalendar.vue"
import LpIcon from "./LpIcon.vue"
import PickerField from "./PickerField.vue"
import LpTimeField from "./LpTimeField.vue"

const props = withDefaults(
  defineProps<PickerFieldProps & {
    /** Selected date "YYYY-MM-DD" (v-model). */
    modelValue?: string
    placeholder?: string
    min?: string
    max?: string
    isDisabled?: (iso: string) => boolean
    /** Days shown struck through and not pickable, as on LpDateRangePicker. */
    isDateUnavailable?: (iso: string) => boolean
    /**
     * Shortcut days beside the calendar. `true` shows the built-in set (Today,
     * Tomorrow, In a week); a list replaces it. Off by default.
     */
    presets?: DatePreset[] | boolean
    /** Intl format for the displayed date. */
    format?: Intl.DateTimeFormatOptions
    /** Also pick a minute; the model becomes "YYYY-MM-DDTHH:mm". */
    time?: boolean
    /** Time a freshly picked day starts at, "HH:mm". */
    defaultTime?: string
    /** Label of the button that closes the popover in `time` mode. Wins over `labels.done`. */
    doneLabel?: string
    /**
     * The picker's own text, plus `previous` / `next` handed on to the
     * calendar inside (whose app-wide scope is "calendar").
     */
    labels?: Partial<DatePickerLabels & CalendarLabels>
    /**
     * Class overrides per part: root (the field box), trigger (the button that opens
     * it), icon, value (the shown date), chevron, panel (the popover), presets (the
     * shortcut list), preset (one shortcut), clear (the clear button), calendar
     * (the calendar inside), times (the time row), timeIcon, timeField (the time input), done (the button that closes it).
     */
    ui?: UiOverrides<DatePickerPart>
  }>(),
  {
    size: "md",
    format: () => ({ year: "numeric", month: "short", day: "numeric" }),
    defaultTime: "00:00",
    menu: true,
  },
)

const emit = defineEmits<{
  (e: "update:modelValue", value: string | undefined): void
  (e: "blur", event: FocusEvent): void
}>()

/** Open from the app as well (v-model:open): a shortcut, a "pick dates" step that opens it for the person. */
const open = defineModel<boolean>("open", { default: false })
const closeAfterPick = useCloseAfterPick(open)

/** Day half of the model; the calendar never sees the time. */
const day = computed(() => (props.modelValue || "").slice(0, 10))

/** Minute half, "HH:mm" — empty when the model carries a date only. */
const minute = computed(() => {
  const at = (props.modelValue || "").slice(11, 16)
  return /^\d{2}:\d{2}$/.test(at) ? at : ""
})

const locale = useLocale(() => props.locale)
const time = useTimeConfig()
const display = computed(() => {
  if (!props.modelValue) return ""
  // Parse as local midnight so the formatted day can't drift across a timezone.
  const [y, m, d] = day.value.split("-").map(Number)
  if (!y || !m || !d) return props.modelValue
  const shown = new Intl.DateTimeFormat(locale.value, props.format).format(new Date(y, m - 1, d))
  return props.time && minute.value ? `${shown}, ${minute.value}` : shown
})

function onPick(picked: string | undefined) {
  // Clicking the selected day again is the calendar's "deselect". Here it is
  // someone confirming the date they already have, so it keeps the value and
  // closes like any other pick; clearing has its own button.
  const v = picked ?? (day.value || undefined)
  if (!props.time) {
    emit("update:modelValue", v)
    closeAfterPick()
    return
  }
  // The popover stays open: the time row below is part of the same choice, and
  // closing on the day would hide it right as it becomes reachable.
  emit("update:modelValue", v ? `${v}T${minute.value || props.defaultTime}` : undefined)
}

function onTime(at: string) {
  // A time without a day would be a model no consumer can use; until a day is
  // picked the row is disabled, so this only guards a stray event.
  if (!day.value) return
  emit("update:modelValue", `${day.value}T${at || props.defaultTime}`)
}

function clear() {
  emit("update:modelValue", undefined)
}

const attrs = useAttrs()
const { field, wrapper, controlAttrs } = useOwnField(() => ({ error: props.error, invalid: props.invalid, disabled: props.disabled }))
const ui = useUi<DatePickerPart>(
  "datePicker",
  () => ({
    ...pickerFieldUi(props.size, "sm:w-36"),
    calendar: "border-0 bg-transparent",
    times: "flex items-center gap-2 border-t border-line px-3 py-2",
    timeIcon: "shrink-0 text-muted",
    timeField: "flex-1",
    done: "shrink-0 rounded-control px-2 py-1 text-xs text-muted transition-colors hover:text-ink",
  }),
  () => props.ui,
)
const text = useLabels<DatePickerLabels>(
  "datePicker",
  {
    placeholder: "Pick a date",
    clear: "Clear",
    done: "Done",
    presets: "Presets",
    today: "Today",
    tomorrow: "Tomorrow",
    inWeek: "In a week",
  },
  () => props.labels,
)

const presetList = computed<DatePreset[]>(() => {
  if (Array.isArray(props.presets)) return props.presets
  return props.presets ? defaultDatePresets(text.value) : []
})

function presetFits(preset: DatePreset): boolean {
  return dayAllowed(preset.date(), props)
}

// A preset is a day like any other click: it closes the popover, or in `time`
// mode keeps it open with the minute already chosen.
function pickPreset(preset: DatePreset) {
  if (presetFits(preset)) onPick(preset.date())
}

const showClear = computed(() => props.clearable && !!props.modelValue && !field.value.disabled)

const presetOptions = computed(() => presetList.value.map((preset) => ({
  label: preset.label,
  disabled: !presetFits(preset),
  selected: !!day.value && day.value === preset.date(),
  select: () => pickPreset(preset),
})))

function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  const now = todayIso(time.value.timeZone)
  const pick = (iso: string | null) => iso && dayAllowed(iso, props) && onPick(iso)
  return m.dayItems({
    shown: display.value,
    iso: props.modelValue,
    today: () => pick(now),
    todayDisabled: day.value === now || !dayAllowed(now, props),
    paste: (text) => pick(dayFromText(text)),
    clear: props.clearable ? clear : undefined,
  })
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
    :placeholder="placeholder ?? text.placeholder"
    icon="lucide:calendar"
    :ui="ui"
    marker="date-picker"
    :clearable="showClear"
    :clear-label="text.clear"
    :presets-label="text.presets"
    :presets="presetOptions"
    @clear="clear"
    @blur="emit('blur', $event)"
    @menu="menuHost.onContextMenu"
  >
    <template #menu><LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" /></template>
    <div class="flex flex-col">
      <LpCalendar
        :model-value="day"
        :min="min"
        :max="max"
        :is-disabled="isDisabled"
        :is-date-unavailable="isDateUnavailable"
        :locale="locale"
        :labels="labels"
        :class="ui.calendar"
        data-part="calendar"
        @update:model-value="onPick"
      />
      <div v-if="time" :class="ui.times" data-part="times">
        <LpIcon name="lucide:clock" :size="15" :class="ui.timeIcon" data-part="timeIcon" />
        <LpTimeField
          :model-value="minute || undefined"
          :disabled="!day"
          :icon="false"
          :locale="locale"
          size="sm"
          :class="ui.timeField"
          data-part="timeField"
          @update:model-value="(at) => onTime(at || '')"
        />
        <button
          type="button"
          :class="ui.done"
          data-part="done"
          @click="open = false"
        >
          {{ doneLabel ?? text.done }}
        </button>
      </div>
    </div>
  </PickerField>
  </FieldWrapper>
</template>
