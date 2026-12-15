<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The time field's parts, for its `ui` prop, `lpConfig({ ui: { timeField } })` and `[data-part]` CSS. */
export type TimeFieldPart = "root" | "icon" | "segment" | "literal"
</script>

<script setup lang="ts">
import { nodeWindow } from "../composables/realm"
import FieldWrapper from "./FieldWrapper.vue"
import { CONTROL_SIZE } from "./controlSize"
import { useUi, type UiOverrides } from "../composables/useUi"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
/*
 * Time-of-day field: hour and minute segments, typed or stepped with the arrow
 * keys (reka TimeField). The model is "HH:mm" (v-model), the same shape a
 * native `<input type="time">` produces, so it drops into a form that used one.
 *
 * It exists because the native input is painted by the browser in the user's
 * system locale — a 24-hour app shows "--:-- --" with an AM/PM segment, in the
 * browser's chrome rather than the kit's. Here the clock is fixed by
 * `hourCycle` (lpConfig's `time.hourCycle`, else 24) and the segments are themed like every other
 * field.
 *
 * The wheel over the focused segment steps it, as LpNumberField's does: a
 * mouse notch is one step (rolling down is later; `invertWheelChange` flips
 * it), an up/down touchpad swipe a step per 24px. Over a segment without
 * focus, sideways, or with `disableWheelChange`, the page scrolls.
 */
import { Time } from "@internationalized/date"
import { TimeFieldInput, TimeFieldRoot } from "reka-ui"
import { computed } from "vue"
import { useTimeConfig } from "../composables/useTimeConfig"
import { useLocale } from "../composables/useLocale"
import { focusLeft, useOwnField, mergeDescribedBy } from "../composables/useField"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useWheelValue } from "../composables/useWheelValue"
import LpIcon from "./LpIcon.vue"
import { formatTimeOfDay, parseTimeOfDay, timeOfDay } from "./timeOfDay"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

const props = withDefaults(
  defineProps<{
    /** Contextual palette metadata; false excludes this control. */
    palette?: PaletteControlOptions
    /** Selected time "HH:mm" (v-model). */
    modelValue?: string
    disabled?: boolean
    invalid?: boolean
    /** A message under the control, as on LpInput: it marks it invalid and shows under it (what `form.field()` hands it). */
    error?: string
    size?: "sm" | "md" | "lg"
    /** 24 or 12-hour clock, independent of the browser locale. Defaults to lpConfig's `time.hourCycle`, else 24. */
    hourCycle?: 12 | 24
    /** Locale for segment order and the AM/PM marker in 12-hour mode. */
    locale?: string
    /** Show the clock icon at the start of the field. */
    icon?: boolean
    /** The wheel over a focused segment steps it unless this is set. */
    disableWheelChange?: boolean
    /** Rolling the wheel down steps the segment earlier instead of later. */
    invertWheelChange?: boolean
    /** Class overrides per part: root (the field box), icon (the clock), segment (an hour, minute or AM/PM), literal (the ":" between). */
    ui?: UiOverrides<TimeFieldPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): Now, Copy, Paste,
     * Clear. False leaves the browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the field's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { palette: undefined, size: "md", hourCycle: undefined, icon: true, ui: undefined, menu: true },
)
const time = useTimeConfig()
const shownLocale = useLocale(() => props.locale)

const emit = defineEmits<{
  (e: "update:modelValue", value: string | undefined): void
  (e: "blur", event: FocusEvent): void
}>()

function onFocusOut(event: FocusEvent) {
  if (focusLeft(event)) emit("blur", event)
}

const value = computed(() => {
  const minutes = parseTimeOfDay(props.modelValue)
  return minutes === undefined ? undefined : new Time(Math.floor(minutes / 60), minutes % 60)
})

function onUpdate(next: unknown) {
  if (!next || typeof next !== "object" || !("hour" in next) || !("minute" in next)) {
    emit("update:modelValue", undefined)
    return
  }
  emit("update:modelValue", timeOfDay(Number(next.hour), Number(next.minute)))
}

const { field, wrapper, ownAttrs } = useOwnField(() => ({ error: props.error, invalid: props.invalid,
  disabled: props.disabled,
}))

function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  const now = new Date()
  const current = timeOfDay(now.getHours(), now.getMinutes())
  const set = (text: string) => {
    const minutes = parseTimeOfDay(text.trim())
    if (minutes !== undefined) emit("update:modelValue", formatTimeOfDay(minutes))
  }
  return [
    { label: m.labels.value.now, icon: "lucide:clock", disabled: props.modelValue === current, onSelect: () => emit("update:modelValue", current) },
    { ...m.copyItem(props.modelValue ?? ""), separatorBefore: true },
    m.pasteItem(set),
    m.clearItem(() => emit("update:modelValue", undefined), !props.modelValue),
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu && !field.value.disabled) ? target : null
  },
  (m) => joinMenus(menuFor(m), props.menuItems),
)

const shellSize = CONTROL_SIZE

// `w-full` is the default, not a rule: a time column of `w-28` must win over it.
const ui = useUi<TimeFieldPart>(
  "timeField",
  () => ({
    root: [
      "lp-entry flex w-full items-center gap-0.5 rounded-control border bg-surface-soft px-3 text-ink lp-state-size focus-within:ring-2 focus-within:ring-ring data-[disabled]:cursor-not-allowed data-[disabled]:opacity-55",
      shellSize[props.size],
      field.value.invalid ? "border-danger focus-within:ring-danger-soft" : "border-line focus-within:border-brand",
    ].join(" "),
    icon: "mr-1.5 shrink-0 text-muted",
    segment: "rounded-sm px-0.5 tabular-nums outline-none focus:bg-brand-soft focus:text-brand data-[placeholder]:text-muted",
    literal: "text-muted",
  }),
  () => props.ui,
)

const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root, () => ownAttrs())

usePaletteControl({ disabled: () => field.value.disabled, invalid: () => field.value.invalid })

/* The wheel steps the focused segment by handing it the arrow key that would. */
const WHEEL_STEP_PX = 24
let segment: HTMLElement | null = null
let travel = 0
function stepSegment(dir: 1 | -1) {
  if (!segment) return false
  const up = props.invertWheelChange ? dir < 0 : dir > 0
  const key = up ? "ArrowUp" : "ArrowDown"
  segment.dispatchEvent(new (nodeWindow(segment).KeyboardEvent)("keydown", { key, code: key, bubbles: true, cancelable: true }))
  return true
}
const wheel = useWheelValue({
  enabled: () => !props.disableWheelChange && !field.value.disabled,
  notchNeedsFocus: true,
  notch: stepSegment,
  pixels(delta, axis) {
    if (axis !== "y") return false
    travel += delta
    while (Math.abs(travel) >= WHEEL_STEP_PX) {
      stepSegment(travel > 0 ? 1 : -1)
      travel -= Math.sign(travel) * WHEEL_STEP_PX
    }
    return true
  },
  rest: () => (travel = 0),
})
function onWheel(event: WheelEvent) {
  const target = event.target as HTMLElement | null
  // Only the segment that has focus, and never the literal ":" between them.
  if (!target?.matches('[data-reka-time-field-segment]:focus:not([data-reka-time-field-segment="literal"])')) return
  segment = target
  wheel(event)
}

/*
 * reka's segments cancel every key but Tab, Escape too, so a popover or a
 * dialog around the field took it as handled and stayed open. Escape is kept
 * from the segment and sent on from the field, uncancelled.
 */
function passEscape(event: KeyboardEvent) {
  if (event.key !== "Escape" || !event.isTrusted) return
  event.stopImmediatePropagation()
  const root = event.currentTarget as HTMLElement
  const Key = nodeWindow(root).KeyboardEvent
  root.parentElement?.dispatchEvent(new Key("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }))
}
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <TimeFieldRoot
    v-slot="{ segments }"
    @keydown.capture="passEscape"
    :model-value="value"
    :hour-cycle="hourCycle ?? time.hourCycle ?? 24"
    :locale="shownLocale"
    granularity="minute"
    :disabled="field.disabled"
    :required="field.required"
    :aria-invalid="field.invalid || undefined"
    :aria-labelledby="field.labelId"
    :class="rootClass"
    data-lp-time-field
    data-lp-ring-owner
    data-part="root"
    v-bind="rest"
    :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
    @update:model-value="onUpdate"
    @focusout="onFocusOut"
    @wheel="onWheel"
    @contextmenu="menuHost.onContextMenu"
  >
    <LpIcon v-if="icon" name="lucide:clock" :size="15" :class="ui.icon" data-part="icon" />
    <!-- Indexed keys: in 12-hour mode the segments hold two "literal" parts
         (the ":" and the space before AM/PM), which a key by part repeats. -->
    <template v-for="(item, i) in segments" :key="i">
      <TimeFieldInput v-if="item.part === 'literal'" :part="item.part" :class="ui.literal" data-part="literal">
        {{ item.value }}
      </TimeFieldInput>
      <TimeFieldInput
        v-else
        :part="item.part"
        :class="ui.segment"
        data-part="segment"
      >
        {{ item.value }}
      </TimeFieldInput>
    </template>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </TimeFieldRoot>
  </FieldWrapper>
</template>
