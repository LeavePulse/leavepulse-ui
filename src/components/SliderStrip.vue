<script lang="ts">
export default { inheritAttrs: false }

/** What LpSlider's `marks` are: a place, with the name of what begins there. */
export interface SliderMark {
  value: number
  label?: string
}
export type StripPart = "track" | "buffered" | "reach" | "fill" | "mark" | "thumb" | "hint"

/** The strip's own classes, for its owners' part tables to start from. */
export const STRIP: Record<StripPart | "root", string> = {
  root: "group/strip relative flex h-5 w-full touch-none items-center rounded-control outline-none any-pointer-coarse:min-h-11 not-aria-disabled:cursor-pointer",
  track: "relative h-1 w-full overflow-hidden rounded-pill bg-ink/15 transition-[height] duration-(--duration-fast) ease-(--ease-emphasized) group-hover/strip:h-1.5 group-focus-visible/strip:h-1.5 any-pointer-coarse:h-1.5 motion-reduce:transition-none",
  buffered: "absolute inset-y-0 bg-ink/10 transition-[width] duration-(--duration-medium) motion-reduce:transition-none",
  reach: "absolute inset-y-0 start-0 bg-ink/10",
  fill: "absolute inset-y-0 start-0 rounded-pill bg-brand",
  mark: "absolute inset-y-0 w-0.5 -translate-x-1/2 bg-surface-raised rtl:translate-x-1/2",
  thumb: "pointer-events-none absolute top-1/2 size-3 -translate-1/2 scale-0 rounded-full bg-brand transition-transform duration-(--duration-fast) ease-(--ease-emphasized) group-hover/strip:scale-100 group-focus-visible/strip:scale-100 group-focus-visible/strip:ring-4 group-focus-visible/strip:ring-ring any-pointer-coarse:scale-100 rtl:translate-x-1/2 motion-reduce:transition-none",
  hint: "pointer-events-none absolute bottom-full -mb-0.5 max-w-56 -translate-x-1/2 truncate rounded-control border border-line bg-surface-raised px-1.5 py-0.5 text-xs font-medium tabular-nums text-ink shadow-panel rtl:translate-x-1/2",
}
</script>

<script setup lang="ts">
/*
 * LpSlider's `seek` look, and the seek bar of both players: a line to a place
 * in something long. It thickens under the pointer, tells the place there,
 * shows what has loaded and where the parts begin.
 *
 * The fill and the thumb spring over to a place that was jumped to and run
 * with the value otherwise (useGlide); the value itself, and what a screen
 * reader is told, are never late.
 */
import { computed, ref, watch } from "vue"
import { nodeWindow } from "../composables/realm"
import { useResizeObserver } from "../composables/useResizeObserver"
import { useGlide, useStrip, type StripWheel } from "./strip"
import { FADE } from "./videoMotion"

const props = withDefaults(
  defineProps<{
    value: number
    min?: number
    max: number
    disabled?: boolean
    step?: number
    page?: number
    /** What the value runs by itself in a second (a playing thing), so that a long frame is not taken for a jump. */
    pace?: number
    commitOnRelease?: boolean
    /** False leaves the keys to whoever is around it. */
    keys?: boolean
    wheel?: StripWheel
    /** How far it has loaded, or the pieces that have. */
    buffered?: number | readonly (readonly [number, number])[]
    marks?: readonly SliderMark[]
    /** The value in words, for the hint and a screen reader. */
    format?: (value: number) => string
    /** For a screen reader, when the hint's words are not enough. */
    describe?: (value: number) => string
    ui: Record<StripPart, string>
    /** The parts' `data-part` names, where the owner calls them something else. */
    names?: Partial<Record<StripPart, string>>
  }>(),
  { min: 0, step: 5, page: 30, pace: 0, keys: true, wheel: true, buffered: undefined, marks: undefined, format: String, describe: undefined, names: undefined },
)
const emit = defineEmits<{
  (e: "update", value: number): void
  (e: "change", value: number): void
  (e: "hold", held: boolean): void
  /** Where a hand keeps the thumb while the value stays (`commitOnRelease`), null once it has let go. */
  (e: "held", value: number | null): void
  (e: "hover", value: number | null, pointerType: string): void
}>()
const slots = defineSlots<{
  /** In place of the line, the marks and the thumb. `progress` is 0 to 1, as drawn. */
  track?(props: { value: number; progress: number; holding: boolean }): unknown
  /** In place of the words over the pointer. */
  hint?(props: { value: number; mark: SliderMark | undefined }): unknown
  default?(): unknown
}>()

const el = ref<HTMLElement | null>(null)
const width = ref(0)
useResizeObserver(el, () => (width.value = el.value?.clientWidth ?? 0), { immediate: true })
const strip = useStrip({
  el: () => el.value,
  value: () => props.value,
  min: () => props.min,
  max: () => props.max,
  enabled: () => !props.disabled,
  step: () => props.step,
  page: () => props.page,
  commitOnRelease: () => props.commitOnRelease,
  wheel: () => props.wheel,
  set: (value) => emit("update", value),
  commit: (value) => emit("change", value),
  hold: (held) => emit("hold", held),
})
const { shown, hover, holding } = strip
watch(strip.held, (value) => emit("held", value), { flush: "sync" })
const share = (value: number) => (props.max > props.min ? Math.min(1, Math.max(0, (value - props.min) / (props.max - props.min))) : 0)
const drawn = useGlide(() => share(shown.value), { width: () => width.value, pace: () => (props.max > props.min ? props.pace / (props.max - props.min) : 0), direct: () => strip.dragged.value, view: () => (el.value ? nodeWindow(el.value) : undefined) })
const percent = (part: number) => `${part * 100}%`

const pieces = computed(() => (typeof props.buffered === "number" ? [[props.min, props.buffered] as const] : (props.buffered ?? [])))
const inner = computed(() => (props.marks ?? []).filter((mark) => mark.value > props.min && mark.value < props.max))
const hintMark = computed(() => (hover.value === null ? undefined : (props.marks ?? []).filter((mark) => mark.value <= hover.value!).at(-1)))
/** Half the hint's width: it stops at the strip's ends. */
const hintEl = ref<HTMLElement | null>(null)
const half = ref(18)
useResizeObserver(hintEl, (_, box) => (half.value = (box as HTMLElement).offsetWidth / 2), { immediate: true })

/** Long things are told in whole units, short ones in tenths. */
const told = (value: number) => (props.max - props.min < 60 ? Math.round(value * 10) / 10 : Math.floor(value))
const named = (part: StripPart) => props.names?.[part] ?? part
watch(hover, (value) => emit("hover", value, strip.hoverBy.value), { flush: "sync" })
defineExpose({ el, valueAt: strip.valueAt })
</script>

<template>
  <div
    ref="el"
    role="slider"
    :tabindex="disabled ? -1 : 0"
    :aria-valuemin="told(min)"
    :aria-valuemax="told(max)"
    :aria-valuenow="told(shown)"
    :aria-valuetext="(describe ?? format)(shown)"
    :aria-disabled="disabled || undefined"
    :data-dragging="holding || undefined"
    v-bind="$attrs"
    @pointerdown="strip.onPointerdown"
    @pointermove="strip.onPointermove"
    @pointerleave="strip.onPointerleave"
    @keydown="keys && strip.onKeydown($event)"
    @wheel="strip.onWheel"
  >
    <slot v-if="slots.track" name="track" :value="shown" :progress="drawn" :holding="holding" />
    <template v-else>
      <div :class="ui.track" :data-part="named('track')">
        <span v-for="(piece, i) in pieces" :key="i" :class="ui.buffered" :data-part="named('buffered')" :style="{ insetInlineStart: percent(share(piece[0])), width: percent(share(piece[1]) - share(piece[0])) }" />
        <span v-if="hover !== null" :class="ui.reach" :data-part="named('reach')" :style="{ width: percent(share(hover)) }" />
        <span :class="ui.fill" :data-part="named('fill')" :style="{ width: percent(drawn) }" />
        <span v-for="mark in inner" :key="mark.value" :class="ui.mark" :data-part="named('mark')" :style="{ insetInlineStart: percent(share(mark.value)) }" />
      </div>
      <span :class="[ui.thumb, holding ? 'scale-100' : '']" :data-part="named('thumb')" :style="{ insetInlineStart: percent(drawn) }" />
    </template>
    <Transition v-bind="FADE">
      <span v-if="hover !== null && !disabled" ref="hintEl" :class="ui.hint" :data-part="named('hint')" :style="{ insetInlineStart: `clamp(${half}px, ${percent(share(hover))}, calc(100% - ${half}px))` }">
        <slot name="hint" :value="hover" :mark="hintMark">{{ [format(hover), hintMark?.label].filter(Boolean).join(" ") }}</slot>
      </span>
    </Transition>
    <slot />
  </div>
</template>
