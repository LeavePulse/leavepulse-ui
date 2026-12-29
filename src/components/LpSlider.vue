<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The slider's parts, for its `ui` prop, `lpConfig({ ui: { slider } })` and `[data-part]` CSS. */
export type SliderPart = "root" | "track" | "fill" | "thumb" | "label" | "reading" | "bar" | "pill" | "buffered" | "reach" | "mark" | "hint"
</script>

<script setup lang="ts">
import FieldWrapper from "./FieldWrapper.vue"
import SliderRail, { RAIL_FILL, RAIL_TRACK } from "./SliderRail.vue"
import type SliderStrip from "./SliderStrip.vue"
import type { SliderMark } from "./SliderStrip.vue"
import type { StripWheel } from "./strip"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
/*
 * A single value on a track (reka Slider underneath, a plain number outside).
 * Arrows, Page keys, Home and End move it; `update:modelValue` fires live and
 * `change` once on release.
 *
 * - `variant`: `rail` (a thumb on a track), `field` (the whole row is the
 *   knob, name and reading inside) or `wake` (a thumbless row of 36 bars: the
 *   bars the value sweeps over spring up with the speed of the sweep, up to
 *   2.6x, and all sink back at the same rate, so the wave is tallest at the
 *   hand).
 * - `variant="seek"`: a place in something long, a track or a recording. The
 *   pointer goes anywhere (`step` and `pageStep` are for the keys and the
 *   wheel), the place under it is told over the line, `buffered` and `marks`
 *   show what has loaded and where the parts begin, with `commitOnRelease` the
 *   value comes once, at the release. A jump from outside (a key, another
 *   part pressed) springs over; the running of the value is followed as it is.
 * - `orientation="vertical"` stands the rail up: a volume in a popup.
 * - `valuePill` (rail, wake): the value in a tag that rises out of the knob
 *   while the slider is hovered, focused or dragged, follows the knob on a
 *   softer spring (`lag` 0..100) so it trails a beat, and leans into the move.
 * - `rubber`: dragging past either end stretches the track (the row, for
 *   `field` and `wake`) along the pull with diminishing returns, then springs
 *   back with a small overshoot when let go.
 * - The wheel: while the slider has focus a mouse notch steps the value
 *   (rolling down is more); a sideways swipe or Shift + wheel moves it on
 *   hover too, by whole steps, with `change` once the fingers rest. A wheel
 *   the slider cannot use (at an end, not focused) scrolls the page.
 * - Under reduced motion the pill sits on the knob, the track does not
 *   stretch and the bars do not rise.
 */
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from "reka-ui"
import { computed, defineAsyncComponent, h, ref, watch } from "vue"
import { formatNumber } from "./format"
import { useLocale } from "../composables/useLocale"
import { useOwnField, mergeDescribedBy } from "../composables/useField"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useResizeObserver } from "../composables/useResizeObserver"
import { nodeWindow } from "../composables/realm"
import { PILL, PILL_ANCHOR, KNOB, WAKE_BARS, WAKE_RISE, stretchShift, stretchTrack, useKnobGlide, useSliderDrag, useSliderWheel, useValuePill, useWake } from "./slider"
import { keepRightPress, LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

const props = withDefaults(
  defineProps<{
    /** Contextual palette metadata; false excludes this control. */
    palette?: PaletteControlOptions
    modelValue?: number
    min?: number
    max?: number
    step?: number
    disabled?: boolean
    /** A message under the control, as on LpInput: it marks it invalid and shows under it (what `form.field()` hands it). */
    error?: string
    /** Marks it invalid without a message of its own (what `form.field()` hands it beside `error`). */
    invalid?: boolean
    /** Accessible name for the thumb when there's no visible label. */
    ariaLabel?: string
    /**
     * `field`: the slider is a whole control row, a knob on an instrument
     * panel. The fill is the value, the name sits inside at the start and the
     * reading at the end ("Bend 60"); drag anywhere along it, or use the keys.
     */
    variant?: "rail" | "field" | "wake" | "seek"
    /** `rail`: which way it lies. A vertical one is as tall as its box, more at the top; without a pill or `rubber`. */
    orientation?: "horizontal" | "vertical"
    /** `seek`: what Page Up and Page Down move by (default ten steps). */
    pageStep?: number
    /** `seek`: a drag moves the thumb alone and gives the value once, at the release. */
    commitOnRelease?: boolean
    /** `seek`: how far it has loaded, or the pieces that have. */
    buffered?: number | readonly (readonly [number, number])[]
    /** `seek`: where parts begin; the hint names the one under the pointer. */
    marks?: readonly SliderMark[]
    /**
     * The wheel: false leaves it to the page. On `seek` also "hover", whose
     * notches step without the focus, and a function that gets the steps
     * turned instead.
     */
    wheel?: StripWheel
    /** `field`: the name inside the row (also its accessible name). */
    label?: string
    /** How the reading is written, in the `field` row, the value pill and to a screen reader (default: the number, in the locale). */
    format?: (value: number) => string
    /** `rail`, `wake`: the value in a tag over the knob while hovered, focused or dragged, trailing it on a softer spring. */
    valuePill?: boolean
    /** 0..100: how far the value pill hangs back behind the knob (0 keeps up, 100 trails well behind). */
    lag?: number
    /** Dragging past either end stretches the track with diminishing returns and springs back when let go. */
    rubber?: boolean
    /**
     * Classes for the parts, per variant: root (the row: under `field` its
     * height, radius and background are the whole control), track (the rail,
     * or the field's full-row track), fill (the filled run, the field's value
     * wash), thumb (the knob, the field's thin line, the wake's hidden one),
     * label (the field's name), reading (the field's value), bar (each of the
     * wake's bars), pill (the value tag over the knob). `seek` has
     * buffered, reach (the part up to the pointer), mark and hint (the words
     * over the pointer) besides.
     */
    ui?: UiOverrides<SliderPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): Copy the reading,
     * Reset to default, Set to minimum, Set to maximum. False leaves the
     * browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the slider's. */
    menuItems?: ContextMenuItemDef[]
    /** What the menu's "Reset to default" puts back. */
    defaultValue?: number
  }>(),
  { palette: undefined, modelValue: 0, min: 0, max: 100, step: 1, variant: "rail", orientation: "horizontal", pageStep: undefined, buffered: undefined, marks: undefined, wheel: true, valuePill: false, lag: 50, rubber: false, menu: true },
)

const emit = defineEmits<{
  // fires live while dragging
  (e: "update:modelValue", value: number): void
  // fires once on release (reka valueCommit) — for commit-vs-preview splits
  (e: "change", value: number): void
  /** A hand took hold of it, or let go. */
  (e: "hold", held: boolean): void
}>()
defineSlots<{
  /** `seek`: in place of the line and the thumb. `progress` is 0 to 1, as drawn; dragging, the keys and the wheel stay. */
  track?(props: { value: number; progress: number; holding: boolean }): unknown
  /** `seek`: in place of the words over the pointer. */
  hint?(props: { value: number; mark: SliderMark | undefined }): unknown
}>()

const fraction = (value: number) => (props.max > props.min ? Math.min(1, Math.max(0, (value - props.min) / (props.max - props.min))) : 0)

function onUpdate(v: number[] | undefined) {
  if (!v || !v.length) return
  if (props.variant === "wake") wake.cross(fraction(props.modelValue), fraction(v[0]!))
  emit("update:modelValue", v[0]!)
}
function onCommit(v: number[] | undefined) {
  if (v && v.length) emit("change", v[0])
}

const { field, wrapper, ownAttrs } = useOwnField(() => ({ invalid: props.invalid, error: props.error, disabled: props.disabled }))

/** The seek look loads with the first one, in a row of its height. */
const SliderSeek = defineAsyncComponent({ loader: () => import("./SliderSeek.vue"), delay: 0, loadingComponent: () => h("div", { class: "h-5 any-pointer-coarse:h-11" }) }) as unknown as typeof SliderStrip
const NO_STRIP = { buffered: "", reach: "", mark: "", hint: "" }
// A slider is full-width by default; putting one in a toolbar means constraining it, and a fixed h-5 has to yield to a denser row.
const upright = computed(() => props.variant === "rail" && props.orientation === "vertical")
const ui = useUi<SliderPart>(
  "slider",
  () =>
    props.variant === "seek"
      ? { ...NO_STRIP, root: "", track: "", fill: "", thumb: "", label: "", reading: "", bar: "", pill: "" }
      : props.variant === "field"
      ? {
          ...NO_STRIP,
          root: `group/knob relative flex h-9 w-full cursor-ew-resize touch-none select-none items-center overflow-hidden rounded-control bg-surface-soft text-sm lp-state has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring data-[disabled]:cursor-not-allowed data-[disabled]:opacity-55`,
          track: "absolute inset-0",
          fill: "absolute inset-y-0 bg-ink/[0.08] transition-colors duration-[var(--duration-fast)] group-hover/knob:bg-ink/[0.11] group-data-[dragging]/knob:bg-ink/[0.13]",
          thumb:
            "block h-3.5 w-0.5 -translate-x-1.5 rounded-pill bg-ink/35 outline-none transition-[background-color,height,opacity] duration-[var(--duration-fast)] data-[hidden]:opacity-0 group-hover/knob:bg-ink/55 group-data-[dragging]/knob:h-4.5 group-data-[dragging]/knob:bg-ink/70 rtl:translate-x-1.5",
          label: "pointer-events-none relative ms-3 truncate text-muted-strong",
          reading: "pointer-events-none relative me-3 ms-auto shrink-0 tabular-nums text-ink",
          bar: "",
          pill: PILL,
        }
      : props.variant === "wake"
        ? {
            ...NO_STRIP,
            root: `group/slider relative flex h-8 w-62 cursor-ew-resize touch-none select-none items-center justify-between rounded-control outline-none lp-state has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-surface data-[disabled]:cursor-not-allowed data-[disabled]:opacity-55`,
            track: "",
            fill: "",
            thumb: "block size-px opacity-0 outline-none",
            label: "",
            reading: "",
            bar: "pointer-events-none h-3 w-[3px] shrink-0 rounded-pill transition-colors duration-[var(--duration-fast)]",
            pill: PILL,
          }
        : {
            ...NO_STRIP,
            root: `group/slider lp-tap relative flex touch-none select-none items-center lp-state data-[disabled]:opacity-55 ${upright.value ? "h-32 w-5 flex-col" : "h-5 w-full"}`,
            track: upright.value ? "relative w-1.5 grow overflow-hidden rounded-pill bg-surface-soft" : RAIL_TRACK,
            fill: upright.value ? "absolute w-full rounded-pill bg-brand" : RAIL_FILL,
            thumb: KNOB,
            label: "",
            reading: "",
            bar: "",
            pill: PILL,
          },
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(
  () => ui.value.root,
  () => ownAttrs(),
)
const locale = useLocale()
const read = (value: number) => (props.format ? props.format(value) : formatNumber(value, locale.value))
const reading = computed(() => read(props.modelValue))
const { dragging, moved, pointed, unpoint, onPointerDown, stretch } = useSliderDrag({ rubber: () => props.rubber && !upright.value && !field.value.disabled })
watch(dragging, (held) => emit("hold", held))

const root = ref<{ $el?: Element } | null>(null)
const rootEl = () => root.value?.$el ?? null
const width = ref(0)
const height = ref(0)
useResizeObserver(
  rootEl,
  (_, el) => {
    width.value = (el as HTMLElement).clientWidth
    height.value = (el as HTMLElement).clientHeight
    measureWords()
  },
  { immediate: true },
)

/*
 * `field`: the thumb line steps aside (fades) while it would run under the
 * name or the reading, and comes back once clear. Both are measured (their
 * offsets ignore the rubber's scale); the line's place is worked out from
 * the value, so a glide toward the reading fades it before it gets there.
 */
const labelEl = ref<HTMLElement | null>(null)
const readingEl = ref<HTMLElement | null>(null)
const words = ref<{ l: [number, number] | null; r: [number, number] | null }>({ l: null, r: null })
const span = (el: HTMLElement | null): [number, number] | null => (el && el.offsetWidth ? [el.offsetLeft, el.offsetLeft + el.offsetWidth] : null)
function measureWords() {
  if (props.variant === "field") words.value = { l: span(labelEl.value), r: span(readingEl.value) }
}
useResizeObserver(labelEl, measureWords, { immediate: true })
useResizeObserver(readingEl, measureWords, { immediate: true })
/* The thumb line is 2px wide, kept inside the row by reka and nudged 6px inward by its own class. */
const FIELD_THUMB = 2
const FIELD_NUDGE = 6
const CLEAR = 4
const thumbHidden = computed(() => {
  if (props.variant !== "field" || !width.value) return false
  const el = rootEl()
  const rtl = !!el && nodeWindow(el).getComputedStyle(el).direction === "rtl"
  const f = fraction(props.modelValue)
  const p = rtl ? 1 - f : f
  const x = p * (width.value - FIELD_THUMB) + FIELD_THUMB / 2 + (rtl ? FIELD_NUDGE : -FIELD_NUDGE)
  return [words.value.l, words.value.r].some((box) => !!box && x >= box[0] - CLEAR && x <= box[1] + CLEAR)
})

/* Rubber: the rail's track scales from its far end and the thumb rides along; the field and wake rows stretch whole, their words held to size. */
const rtl = () => {
  const el = rootEl()
  return !!el && nodeWindow(el).getComputedStyle(el).direction === "rtl"
}
const physical = computed(() => {
  const f = fraction(props.modelValue)
  return rtl() ? 1 - f : f
})
const railStyle = computed(() => stretchTrack(stretch.value, width.value))
const rowStyle = computed(() => (props.variant !== "rail" ? stretchTrack(stretch.value, width.value) : undefined))
const wordStyle = computed(() => (stretch.value && width.value ? { scale: `${1 / (1 + Math.abs(stretch.value) / width.value)} 1` } : undefined))

const turn = useSliderWheel({
  values: () => [props.modelValue],
  min: () => props.min,
  max: () => props.max,
  step: () => props.step,
  disabled: () => !!field.value.disabled || props.wheel === false,
  root: rootEl,
  upright: () => upright.value,
  set: onUpdate,
  commit: onCommit,
})

/* The way over to a value set from outside, or to a place pressed away from the knob. */
const glide = useKnobGlide({
  share: () => fraction(props.modelValue),
  length: () => (upright.value ? height.value : width.value),
  knob: () => (props.variant === "field" ? FIELD_THUMB : 16),
  direct: () => moved.value || turn.wheeling.value || props.variant === "wake" || props.variant === "seek",
  view: () => {
    const el = rootEl()
    return el ? nodeWindow(el) : undefined
  },
})
const thumbStyle = computed(() => {
  const over = glide.shift.value
  if (upright.value) return over ? { translate: `0 ${-over}px` } : undefined
  const x = (over && rtl() ? -over : over) + (stretch.value && props.variant === "rail" ? stretchShift(stretch.value, physical.value) : 0)
  // The field's line stands a little inward by its own class, which an inline translate takes the place of.
  const inward = props.variant === "field" ? (rtl() ? FIELD_NUDGE : -FIELD_NUDGE) : 0
  return x ? { translate: `${x + inward}px 0` } : undefined
})
const fillStyle = computed((): Record<string, string> | undefined => {
  if (!glide.shift.value) return undefined
  const rest = `${(1 - glide.drawn.value) * 100}%`
  return upright.value ? { top: rest } : rtl() ? { left: rest } : { right: rest }
})

/* The value pill, on its own softer spring. */
const pill = useValuePill({ fraction: () => fraction(props.modelValue), lag: () => props.lag, thumb: props.variant === "wake" ? 0 : 16, root })
watch(() => props.modelValue, () => props.valuePill && pill.follow())
const pillStyle = computed(() =>
  props.variant === "rail" && stretch.value ? { ...pill.style.value, translate: `${stretchShift(stretch.value, physical.value)}px 0` } : pill.style.value,
)

/* The wake's bars: lit up to the value, each standing taller by the energy it holds. */
const wake = useWake(rootEl)
const bars = computed(() => {
  const f = fraction(props.modelValue)
  return wake.energy.value.map((e, i) => ({ lit: (i + 0.5) / WAKE_BARS <= f, rise: 1 + WAKE_RISE * e }))
})

// A value the menu sets lands as a finished move: `change` follows, as after a drag.
function setFromMenu(value: number) {
  onUpdate([value])
  onCommit([value])
}
function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  const reset = props.defaultValue
  const [low, high] = m.boundItems(props.min, props.max, props.modelValue, read, setFromMenu)
  return [
    m.copyItem(reading.value),
    ...(reset === undefined ? [] : [m.resetItem(() => setFromMenu(reset), props.modelValue === reset)]),
    { ...low!, separatorBefore: true },
    high!,
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu && !field.value.disabled) ? target : null
  },
  (m) => ({ title: props.label || props.ariaLabel, items: joinMenus(menuFor(m), props.menuItems) }),
)

usePaletteControl({ disabled: () => field.value.disabled })
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <SliderSeek
    v-if="variant === 'seek'"
    :id="field.id"
    :class="[rootClass, field.disabled ? 'opacity-55' : '']"
    data-part="root" v-bind="rest"
    data-variant="seek"
    data-lp-slider
    :aria-label="ariaLabel ?? label"
    :aria-labelledby="ariaLabel || label ? undefined : field.labelId"
    :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
    :aria-invalid="field.invalid || undefined"
    :value="props.modelValue"
    :min="min"
    :max="max"
    :step="step"
    :page="pageStep ?? step * 10"
    :disabled="field.disabled"
    :commit-on-release="commitOnRelease"
    :wheel="props.wheel"
    :buffered="buffered"
    :marks="marks"
    :format="read"
    :ui="ui"
    @update="(value) => onUpdate([value])"
    @change="(value) => onCommit([value])"
    @hold="(held) => emit('hold', held)"
    @contextmenu="menuHost.onContextMenu"
  >
    <template v-if="$slots.track" #track="given"><slot name="track" v-bind="given" /></template>
    <template v-if="$slots.hint" #hint="given"><slot name="hint" v-bind="given" /></template>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </SliderSeek>
  <SliderRoot
    v-else
    ref="root"
    :orientation="orientation"
    :model-value="[props.modelValue]"
    :min="min"
    :max="max"
    :step="step"
    :disabled="field.disabled"
    :class="rootClass"
    :style="rowStyle"
    data-part="root" v-bind="rest"
    :data-dragging="dragging || turn.wheeling.value || undefined"
    :data-variant="variant"
    data-lp-slider
    @pointerdown.capture="menu && keepRightPress($event)"
    @contextmenu="menuHost.onContextMenu"
    :data-lp-pointed="pointed || undefined"
    @pointerdown="onPointerDown"
    @keydown.capture="unpoint"
    @focusout="unpoint"
    @wheel="turn.onWheel"
    @update:model-value="onUpdate"
    @value-commit="onCommit"
  >
    <template v-if="variant === 'field'">
      <!-- The row is the track: the fill is the value, the name and the reading ride on top. -->
      <SliderTrack :class="ui.track" data-part="track">
        <SliderRange :class="ui.fill" :style="fillStyle" data-part="fill" />
      </SliderTrack>
      <span ref="labelEl" :class="ui.label" :style="wordStyle" data-part="label">{{ label }}</span>
      <span ref="readingEl" :class="ui.reading" :style="wordStyle" data-part="reading">{{ reading }}</span>
      <SliderThumb
        :id="field.id"
        :aria-label="ariaLabel ?? label"
        :aria-labelledby="ariaLabel || label ? undefined : field.labelId"
        :aria-valuetext="reading"
        :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
        :aria-invalid="field.invalid || undefined"
        :style="thumbStyle"
        :data-hidden="thumbHidden || undefined"
        :class="ui.thumb"
        data-part="thumb"
      />
    </template>
    <template v-else-if="variant === 'wake'">
      <!-- No thumb to see: the bars are the value, the swept ones rise with the sweep's speed. -->
      <span
        v-for="(bar, i) in bars"
        :key="i"
        aria-hidden="true"
        data-part="bar"
        :data-lit="bar.lit || undefined"
        :class="[ui.bar, bar.lit ? 'bg-ink' : 'bg-ink/20']"
        :style="bar.rise > 1 ? { scale: `1 ${bar.rise}` } : undefined"
      />
      <SliderThumb
        :id="field.id"
        :aria-label="ariaLabel"
        :aria-labelledby="ariaLabel ? undefined : field.labelId"
        :aria-valuetext="format ? reading : undefined"
        :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
        :aria-invalid="field.invalid || undefined"
        :class="ui.thumb"
        data-part="thumb"
      />
    </template>
    <template v-else>
      <SliderRail :style="railStyle" :track-class="ui.track" :fill-class="ui.fill" :fill-style="fillStyle" />
      <SliderThumb
        :id="field.id"
        :aria-label="ariaLabel"
        :aria-labelledby="ariaLabel ? undefined : field.labelId"
        :aria-valuetext="format ? reading : undefined"
        :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
        :aria-invalid="field.invalid || undefined"
        :style="thumbStyle"
        :class="ui.thumb"
        data-part="thumb"
      />
    </template>
    <span v-if="valuePill && variant !== 'field' && !upright" :class="PILL_ANCHOR" :style="pillStyle" aria-hidden="true">
      <span :class="ui.pill" data-part="pill">{{ reading }}</span>
    </span>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </SliderRoot>
  </FieldWrapper>
</template>
