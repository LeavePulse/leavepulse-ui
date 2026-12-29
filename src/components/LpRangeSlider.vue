<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The range slider's parts, for its `ui` prop, `lpConfig({ ui: { rangeSlider } })` and `[data-part]` CSS. */
export type RangeSliderPart = "root" | "track" | "fill" | "thumb" | "label" | "pill"
</script>

<script setup lang="ts">
import FieldWrapper from "./FieldWrapper.vue"
import SliderRail, { RAIL_FILL, RAIL_TRACK } from "./SliderRail.vue"
import { useUi, type UiOverrides } from "../composables/useUi"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
/*
 * Two thumbs on one track: a range rather than a value. A price "from – to",
 * a stretch of a clip to loop, a span of years. The model is `[low, high]`;
 * the thumbs cannot cross, and `minGap` keeps them that many units apart.
 * Each thumb can carry a label above it (`format`), shown while it is hovered,
 * focused or dragged, so the numbers are readable without a second readout.
 * With `valuePill` the two labels become pills that rise while the slider is
 * in use and follow their thumbs on a softer spring (`lag` 0..100), trailing
 * a beat and leaning into the move. With `rubber`, dragging past either end
 * stretches the track with diminishing returns and springs it back on release.
 * The wheel moves the focused thumb, or the one nearest the pointer: a mouse
 * notch steps it while the slider has focus (rolling down is more), a
 * sideways swipe or Shift + wheel slides it on hover too, by whole steps,
 * with `change` once the fingers rest. A thumb at its end (or against the
 * other) leaves the wheel to the page.
 */
import { SliderRoot, SliderThumb } from "reka-ui"
import { computed, ref, watch } from "vue"
import { useResizeObserver } from "../composables/useResizeObserver"
import { nodeWindow } from "../composables/realm"
import { formatNumber } from "./format"
import { useLocale } from "../composables/useLocale"
import { useOwnField, mergeDescribedBy } from "../composables/useField"
import { useMergedAttrs } from "../composables/useMergedClass"
import { PILL, KNOB, PILL_ANCHOR, stretchShift, stretchTrack, useKnobGlide, useSliderDrag, useSliderWheel, useValuePill } from "./slider"
import { keepRightPress, LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

const props = withDefaults(
  defineProps<{
    /** Contextual palette metadata; false excludes this control. */
    palette?: PaletteControlOptions
    modelValue?: [number, number]
    min?: number
    max?: number
    step?: number
    /** The least distance the two ends keep between them, in model units. */
    minGap?: number
    disabled?: boolean
    /** A message under the control, as on LpInput: it marks it invalid and shows under it (what `form.field()` hands it). */
    error?: string
    /** Marks it invalid without a message of its own (what `form.field()` hands it beside `error`). */
    invalid?: boolean
    /** Accessible names for the two thumbs when there's no visible label. */
    ariaLabels?: [string, string]
    /** Label over each thumb while it is in use: `(value) => "1:05"`. */
    format?: (value: number) => string
    /** Each end's value in a pill that rises while the slider is hovered, focused or dragged and trails its thumb on a softer spring. */
    valuePill?: boolean
    /** 0..100: how far the value pills hang back behind their thumbs (0 keeps up, 100 trails well behind). */
    lag?: number
    /** Dragging past either end stretches the track with diminishing returns and springs back when let go. */
    rubber?: boolean
    /**
     * Class overrides per part: root, track (the rail), fill (the stretch between
     * the ends), thumb (each knob), label (the `format` reading over a thumb), pill
     * (the `valuePill` reading).
     */
    ui?: UiOverrides<RangeSliderPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): Copy the range,
     * Reset to default, Full range. False leaves the browser's own menu.
     * Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the slider's. */
    menuItems?: ContextMenuItemDef[]
    /** What the menu's "Reset to default" puts back. */
    defaultValue?: [number, number]
  }>(),
  { palette: undefined, ui: undefined, modelValue: () => [0, 100], min: 0, max: 100, step: 1, minGap: 0, valuePill: false, lag: 50, rubber: false, menu: true, defaultValue: undefined },
)

const emit = defineEmits<{
  // fires live while dragging
  (e: "update:modelValue", value: [number, number]): void
  // fires once on release (reka valueCommit) — for commit-vs-preview splits
  (e: "change", value: [number, number]): void
}>()

function pair(v: number[] | undefined): [number, number] | null {
  return v && v.length >= 2 ? [v[0]!, v[1]!] : null
}
function onUpdate(v: number[] | undefined) {
  const value = pair(v)
  if (value) emit("update:modelValue", value)
}
function onCommit(v: number[] | undefined) {
  const value = pair(v)
  if (value) emit("change", value)
}

const { field, wrapper, ownAttrs } = useOwnField(() => ({ invalid: props.invalid, error: props.error, disabled: props.disabled }))

const ui = useUi<RangeSliderPart>(
  "rangeSlider",
  () => ({
    root: `group/slider lp-tap relative flex h-5 w-full touch-none select-none items-center lp-state data-[disabled]:opacity-55`,
    track: RAIL_TRACK,
    fill: RAIL_FILL,
    thumb: `group/thumb relative ${KNOB}`,
    label: labelClass,
    pill: PILL,
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root, () => ownAttrs())
const { dragging, moved, pointed, unpoint, onPointerDown, stretch } = useSliderDrag({ rubber: () => props.rubber && !field.value.disabled })

const fraction = (value: number) => (props.max > props.min ? Math.min(1, Math.max(0, (value - props.min) / (props.max - props.min))) : 0)
const root = ref<{ $el?: Element } | null>(null)
const rootEl = () => root.value?.$el ?? null
const width = ref(0)
useResizeObserver(rootEl, (_, el) => (width.value = (el as HTMLElement).clientWidth), { immediate: true })
const rtl = () => {
  const el = rootEl()
  return el ? nodeWindow(el).getComputedStyle(el).direction === "rtl" : false
}
/* Rubber: the track scales from its far end and each thumb (and its pill) rides along by its place on it. */
const railStyle = computed(() => stretchTrack(stretch.value, width.value))
const stretched = (index: 0 | 1) => {
  if (!stretch.value) return 0
  const f = fraction(props.modelValue[index])
  return stretchShift(stretch.value, rtl() ? 1 - f : f)
}
const shift = (index: 0 | 1) => (stretch.value ? `${stretched(index)}px 0` : undefined)

/* The way over to values set from outside. */
const glides = ([0, 1] as const).map((index) =>
  useKnobGlide({
    share: () => fraction(props.modelValue[index]),
    length: () => width.value,
    knob: () => 16,
    direct: () => moved.value || wheel.wheeling.value,
    view: () => {
      const el = rootEl()
      return el ? nodeWindow(el) : undefined
    },
  }),
)
const thumbStyle = (index: 0 | 1) => {
  const over = glides[index]!.shift.value
  const x = (over && rtl() ? -over : over) + stretched(index)
  return x ? { translate: `${x}px 0` } : undefined
}
const fillStyle = computed((): Record<string, string> | undefined => {
  const [low, high] = glides
  if (!low!.shift.value && !high!.shift.value) return undefined
  const start = `${low!.drawn.value * 100}%`
  const end = `${(1 - high!.drawn.value) * 100}%`
  return rtl() ? { right: start, left: end } : { left: start, right: end }
})

const wheel = useSliderWheel({
  values: () => [props.modelValue[0], props.modelValue[1]],
  min: () => props.min,
  max: () => props.max,
  step: () => props.step,
  minGap: () => Math.round(props.minGap / props.step) * props.step,
  disabled: () => !!field.value.disabled,
  root: rootEl,
  set: onUpdate,
  commit: onCommit,
})

const pills = ([0, 1] as const).map((index) => useValuePill({ fraction: () => fraction(props.modelValue[index]), lag: () => props.lag, thumb: 16, root }))
watch(() => [props.modelValue[0], props.modelValue[1]], () => props.valuePill && pills.forEach((p) => p.follow()))
const locale = useLocale()
const reading = (value: number) => (props.format ? props.format(value) : formatNumber(value, locale.value))

const labelClass =
  "pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 translate-y-0.5 rounded-control bg-surface-raised px-1.5 py-0.5 text-[11px] whitespace-nowrap text-ink tabular-nums opacity-0 shadow-sm transition-[opacity,translate] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] group-hover/thumb:translate-y-0 group-hover/thumb:opacity-100 group-focus-visible/thumb:translate-y-0 group-focus-visible/thumb:opacity-100 group-active/thumb:translate-y-0 group-active/thumb:opacity-100 motion-reduce:transition-none"

// A range the menu sets lands as a finished move: `change` follows, as after a drag.
function setFromMenu(value: [number, number]) {
  onUpdate(value)
  onCommit(value)
}
const same = (a: readonly number[], b: readonly number[]) => a[0] === b[0] && a[1] === b[1]
function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  const [low, high] = props.modelValue
  const reset = props.defaultValue
  const full: [number, number] = [props.min, props.max]
  return [
    m.copyItem(`${reading(low)} – ${reading(high)}`),
    ...(reset ? [m.resetItem(() => setFromMenu([reset[0], reset[1]]), same(props.modelValue, reset))] : []),
    { label: m.labels.value.fullRange, icon: "lucide:chevrons-left-right", disabled: same(props.modelValue, full), onSelect: () => setFromMenu(full) },
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu && !field.value.disabled) ? target : null
  },
  (m) => joinMenus(menuFor(m), props.menuItems),
)

usePaletteControl({ disabled: () => field.value.disabled })
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <SliderRoot
    :model-value="[props.modelValue[0], props.modelValue[1]]"
    :min="min"
    :max="max"
    :step="step"
    :min-steps-between-thumbs="Math.round(minGap / step)"
    :disabled="field.disabled"
    ref="root"
    :class="rootClass"
    data-lp-range-slider
    data-part="root"
    v-bind="rest"
    :data-dragging="dragging || wheel.wheeling.value || undefined"
    @pointerdown.capture="menu && keepRightPress($event)"
    @contextmenu="menuHost.onContextMenu"
    :data-lp-pointed="pointed || undefined"
    @pointerdown="onPointerDown"
    @keydown.capture="unpoint"
    @focusout="unpoint"
    @wheel="wheel.onWheel"
    @update:model-value="onUpdate"
    @value-commit="onCommit"
  >
    <SliderRail :track-class="ui.track" :fill-class="ui.fill" :fill-style="fillStyle" :style="railStyle" />
    <SliderThumb
      v-for="index in [0, 1] as const"
      :key="index"
      :id="index === 0 ? field.id : undefined"
      :aria-label="ariaLabels?.[index]"
      :aria-labelledby="ariaLabels ? undefined : field.labelId"
      :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
      :aria-invalid="field.invalid || undefined"
      :class="ui.thumb"
      data-part="thumb"
      :style="thumbStyle(index)"
    >
      <span v-if="format && !valuePill" :class="ui.label" data-part="label">{{ format(props.modelValue[index]) }}</span>
    </SliderThumb>
    <template v-if="valuePill">
      <span
        v-for="index in [0, 1] as const"
        :key="`pill-${index}`"
        :class="PILL_ANCHOR"
        :style="shift(index) ? { ...pills[index].style.value, translate: shift(index) } : pills[index].style.value"
        aria-hidden="true"
      >
        <span :class="ui.pill" data-part="pill">{{ reading(props.modelValue[index]) }}</span>
      </span>
    </template>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </SliderRoot>
  </FieldWrapper>
</template>
