<script lang="ts">
// The consumer's `class` is merged into the root's own rather than appended to
// it, so opt out of the automatic pass-through that would add it a second
// time, unmerged.
export default { inheritAttrs: false }

/** LpSegmented's parts, for its `ui` prop, `lpConfig({ ui: { segmented } })` and `[data-part]` CSS. */
export type SegmentedPart = "root" | "strip" | "item" | "pill" | "icon" | "label"
</script>

<script setup lang="ts" generic="Multiple extends boolean = false">
import FieldWrapper from "./FieldWrapper.vue"
import { CONTROL_SIZE } from "./controlSize"
import { isHTMLElement } from "../composables/useView"
import { nodeWindow } from "../composables/realm"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
/*
 * Segmented control — a compact bar of mutually-exclusive options with a sliding
 * pill marking the selection (iOS-style). Built on reka ToggleGroup for the
 * roving-focus/keyboard wiring; the pill rides motion-v's shared layoutId, the
 * same trick as LpTabs/LpPagination. Use it for short option sets (2–5) where a
 * full Tabs bar is too heavy — view switches, density toggles, on/off-ish picks.
 *
 * `multiple` turns it into a bar of independent toggles (log levels to show,
 * series on a chart): `v-model` is then an array, each segment that is on
 * carries its own pill, and none has to stay on.
 *
 * `pill="jelly"` (the default under the soft look) swaps the sliding pill for
 * one that stretches over the old and the new segment as it moves, its front
 * edge first, then lands with a small wobble (useJellyPill). Keys, hover and
 * reduced motion behave the same either way.
 *
 * A bar wider than its container fits itself in steps: first each label gives
 * up width to an ellipsis, never below three letters (a short label keeps its
 * whole width); then segments with an icon show the icon alone (the label
 * stays their name and shows in a tooltip); past that the labels are whole
 * again and the row scrolls sideways inside the bar (LpScrollStrip: wheel, drag, edges faded over a
 * couple of letters) with the segment that is on kept in view. A bar that
 * fits looks exactly as before. Under a larger system font no label is cut
 * (fitGrown, below).
 * The scrolling row reaches 12px above and below the bar (padding taken back
 * by a negative margin): a scroller clips what it holds, and the segments'
 * thumb-sized hit areas reach past their edges. The row itself lets presses
 * through (only the segments take them), so that strip over the neighbours
 * above and below never swallows a click meant for them.
 */
import { Motion } from "motion-v"
import { ToggleGroupItem, ToggleGroupRoot } from "reka-ui"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from "vue"
import { textGrowth } from "../composables/textGrowth"
import { useResizeObserver } from "../composables/useResizeObserver"
import LpScrollStrip from "./LpScrollStrip.vue"
import { useOwnField, mergeDescribedBy } from "../composables/useField"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useFillSelection } from "../looks/look"
import { toneLook } from "./tone"
import { usePillTransition } from "../composables/usePillTransition"
import { useJellyPill, usePillMode, type PillMode } from "../composables/useJellyPill"
import AttentionDot from "./AttentionDot.vue"
import LpIcon from "./LpIcon.vue"
import LpTooltip from "./LpTooltip.vue"
import type { LpOptionBase } from "./options"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

/** `icon` shows before the label, or alone for an icon-only segment. */
export interface SegmentedOption extends LpOptionBase<string> {
  /**
   * Accessible name for an icon-only segment. Without it the raw `value` is
   * announced, which is an identifier rather than words.
   */
  ariaLabel?: string
  /** A small dot on the segment: something behind it wants a look (as LpTabs' `dot`). */
  dot?: boolean
  /** The segment's colour when it is on (a tone name): "Online" green, "Banned" red. */
  tone?: string
}

const props = withDefaults(
  defineProps<{
    /** Contextual palette metadata; false excludes this control. */
    palette?: PaletteControlOptions
    modelValue?: Multiple extends true ? string[] : string
    options: SegmentedOption[]
    /** Several segments on at once; `v-model` is then the array of values on. */
    multiple?: Multiple
    size?: "sm" | "md" | "lg"
    /** Stretch to fill the container with equal-width segments; a label too long for its share is cut, down to three letters. */
    block?: boolean
    disabled?: boolean
    /** A message under the control, as on LpInput: it marks it invalid and shows under it (what `form.field()` hands it). */
    error?: string
    /** Marks it invalid without a message of its own (what `form.field()` hands it beside `error`). */
    invalid?: boolean
    /**
     * The pill glides under the hovered segment and springs back on leave (the
     * default, as in LpTabs). False pins it to the selected segment and hover
     * only tints the label.
     */
    hoverFollow?: boolean
    /**
     * How the single-choice pill moves: "slide" flies it to the new segment,
     * "jelly" stretches it over both and lands with a wobble. Unset follows
     * the look (`Look.pill`; jelly under the soft look), else "slide".
     */
    pill?: PillMode
    /** Classes for the parts: root (the bar), strip (the row that scrolls when the bar has no room), item, pill, icon, label. */
    ui?: UiOverrides<SegmentedPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): the options as
     * one-of items (tick-boxes with `multiple`), Reset to default. False
     * leaves the browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the bar's. */
    menuItems?: ContextMenuItemDef[]
    /** What the menu's "Reset to default" puts back. */
    defaultValue?: Multiple extends true ? string[] : string
  }>(),
  { palette: undefined, size: "md", block: false, hoverFollow: true, multiple: undefined, pill: undefined, menu: true, defaultValue: undefined },
)

const emit = defineEmits<{
  (e: "update:modelValue", value: Multiple extends true ? string[] : string): void
}>()

// reka types the payload as AcceptableValue|AcceptableValue[]; in single mode it's
// the chosen string (or "" on deselect). We keep a value selected — clicking the
// active segment again shouldn't clear it — so ignore the deselect-to-empty.
/* `multiple` is typed by the generic, so Vue cannot cast it as a boolean: a bare
   `multiple` attribute arrives as "". Read both as on. */
const isMultiple = computed(() => props.multiple === true || (props.multiple as unknown) === "")

function onChange(v: unknown) {
  type Value = Multiple extends true ? string[] : string
  if (isMultiple.value) emit("update:modelValue", (Array.isArray(v) ? v.map(String) : []) as Value)
  else if (typeof v === "string" && v) emit("update:modelValue", v as Value)
}
const isOn = (value: string) =>
  Array.isArray(props.modelValue) ? props.modelValue.includes(value) : props.modelValue === value

const sizeCls = CONTROL_SIZE
const pillMode = usePillMode(() => props.pill)
const jelly = computed(() => pillMode.value === "jelly" && !isMultiple.value)

// The bar sizes itself from `size` and `block`, which is right until a consumer
// needs it flush against something — `class="p-0"` and `class="rounded-none"`
// have to reach the root rather than losing a coin toss with stylesheet order.
const fill = useFillSelection()
const ui = useUi<SegmentedPart>(
  "segmented",
  () => ({
    root: [
      fill.value ? "inline-flex min-w-0 max-w-full items-center rounded-control border border-line-strong bg-surface-inset p-1" : "inline-flex min-w-0 max-w-full items-center rounded-control border border-line bg-surface-soft p-1",
      sizeCls[props.size],
      // `w-fit`, not left to the parent: in a column a flex item stretches, and
      // the options sat on the left of an empty bar (the theme studio met it).
      props.block ? "flex w-full" : "w-fit",
    ].join(" "),
    strip: "h-full min-w-0",
    item: "lp-tap pointer-events-auto relative inline-flex h-full min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-inner font-medium outline-none lp-state focus-visible:ring-2 focus-visible:ring-ring data-[state=on]:text-ink data-[state=off]:text-muted data-[state=off]:hover:text-ink disabled:cursor-not-allowed disabled:opacity-55",
    pill: fill.value ? "absolute inset-0 z-0 rounded-inner border border-transparent bg-selected" : "absolute inset-0 z-0 rounded-inner border border-line bg-surface-raised shadow-sm",
    icon: "relative z-10 inline-flex shrink-0",
    label: "relative z-10 min-w-0 truncate",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root, () => ownAttrs())

/* A toned segment, when on: its text and its pill in the tone. */
const toneText = (opt: SegmentedOption) => (opt.tone ? toneLook(opt.tone).text : "")
const tonePill = (opt: SegmentedOption) => (opt.tone ? `${toneLook(opt.tone).softBg} border-transparent` : "")

const { field, wrapper, ownAttrs } = useOwnField(() => ({ invalid: props.invalid, error: props.error, disabled: props.disabled }))

const pillId = `lp-segmented-${useId()}`
const pillTransition = usePillTransition()

// The pill sits under the hovered segment, falling back to the selected one;
// a disabled segment never draws it.
const hovered = ref<string | null>(null)
function onEnter(opt: SegmentedOption) {
  if (props.hoverFollow && !isMultiple.value && !opt.disabled && !field.value.disabled) hovered.value = opt.value
}
function pillUnder(value: string): boolean {
  return hovered.value ? hovered.value === value : value === props.modelValue
}

// The jelly pill is one element for the whole bar, under the same segment.
const strip = ref<InstanceType<typeof LpScrollStrip> | null>(null)
const jellyKey = computed(() => {
  if (!jelly.value) return null
  const key = hovered.value ?? (typeof props.modelValue === "string" ? props.modelValue : null)
  return props.options.some((opt) => opt.value === key && !opt.disabled) ? key : null
})
const jellyPill = useJellyPill({ container: () => strip.value?.scroller, key: () => jellyKey.value, enabled: () => jelly.value })
const jellyTone = computed(() => {
  const opt = props.options.find((o) => o.value === jellyKey.value)
  return opt && isOn(opt.value) ? tonePill(opt) : ""
})

/*
 * Drop focus after a pointer pick, as LpTabs does: the bar is a roving-focus
 * group, so a click that leaves focus on a segment quietly hands the arrow
 * keys to it, and whatever the page does with arrows looks broken until the
 * user clicks elsewhere. Keyboard navigation never fires a pointer event, so
 * it keeps focus as before.
 */
function releaseFocusAfterPointer(event: PointerEvent) {
  const target = event.currentTarget
  if (isHTMLElement(target)) target.blur()
}

type Value = Multiple extends true ? string[] : string
const sameValue = (a: unknown, b: unknown) => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v) => b.includes(v)) : a === b)
function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  return [
    ...m.choiceItems(
      props.options.map((o) => ({ value: o.value, label: o.label ?? o.ariaLabel, icon: o.icon, disabled: o.disabled })),
      isOn,
      (value) =>
        isMultiple.value
          ? emit("update:modelValue", (isOn(value) ? (props.modelValue as string[]).filter((v) => v !== value) : props.options.map((o) => o.value).filter((v) => v === value || isOn(v))) as Value)
          : onChange(value),
      isMultiple.value,
    ),
    ...(props.defaultValue === undefined
      ? []
      : [{ ...m.resetItem(() => emit("update:modelValue", props.defaultValue as Value), sameValue(props.modelValue, props.defaultValue)), separatorBefore: true }]),
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu && !field.value.disabled) ? target : null
  },
  (m) => joinMenus(menuFor(m), props.menuItems),
)

/*
 * The floor each segment shrinks to: its padding, icon and dot, plus its label
 * cut to no less than three letters and an ellipsis (and no less than
 * LABEL_FLOOR px; a label shorter than that keeps all of it). Summed from the
 * parts rather than read off the segment, whose own width is stretched by
 * `block` and by the floor already set (measuring that fed the floor back into
 * itself). `scrollWidth` is the whole label even while cut, and a label shown
 * to assistive tech only (icon-only, below) is still measured whole.
 *
 * When the floors still do not fit the room the bar has, segments with an
 * icon drop their label and show the icon alone (the label stays their name
 * and shows in a tooltip); only past that does the row scroll. The room is the
 * bar's own width with `block`, else its container's, so the choice does not
 * depend on the widths it changes.
 */
const LABEL_FLOOR = 56
const STUB_LETTERS = 3
interface ItemSize { base: number; gap: number; label: number; stub: number; full: number; pad: number; icon: boolean }
const sizes = ref<Record<string, ItemSize>>({})
const iconOnly = ref(false)
/*
 * Under a larger system font a label is not cut: the labels and the padding
 * beside them give back as much of the growth as the row needs, never past the
 * usual size; then a label of several words takes two lines and the bar grows
 * taller for them. Only a row still too wide scrolls.
 */
const TWO_LINES = 2.3
const textScale = ref(1)
/** The bar's height with labels on two lines, 0 while they are on one. */
const twoLines = ref(0)
const container = shallowRef<HTMLElement | null>(null)
let ruler: HTMLCanvasElement | null = null
function textWidth(el: HTMLElement, text: string): number {
  const view = nodeWindow(el)
  ruler ??= view.document.createElement("canvas")
  const ctx = ruler.getContext("2d")
  if (!ctx) return 0
  const s = view.getComputedStyle(el)
  ctx.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
  return ctx.measureText(text).width
}
function labelFloor(label: HTMLElement): { label: number; stub: number; full: number } {
  const full = label.scrollWidth
  const text = label.textContent ?? ""
  if ([...text].length <= STUB_LETTERS) return { label: full, stub: full, full }
  const stub = textWidth(label, `${[...text].slice(0, STUB_LETTERS).join("")}\u2026`)
  return { label: Math.min(full, Math.max(stub, LABEL_FLOOR)), stub: Math.min(full, stub), full }
}
function room(row: HTMLElement): number {
  const bar = row.parentElement?.parentElement
  if (!bar) return Infinity
  const view = nodeWindow(bar)
  const inner = (node: HTMLElement) => {
    const s = view.getComputedStyle(node)
    return node.clientWidth - (parseFloat(s.paddingLeft) || 0) - (parseFloat(s.paddingRight) || 0)
  }
  const barStyle = view.getComputedStyle(bar)
  const frame = (parseFloat(barStyle.paddingLeft) || 0) + (parseFloat(barStyle.paddingRight) || 0) + (parseFloat(barStyle.borderLeftWidth) || 0) + (parseFloat(barStyle.borderRightWidth) || 0)
  if (props.block) return inner(bar)
  let host = bar.parentElement
  while (host && view.getComputedStyle(host).display === "contents") host = host.parentElement
  container.value = host
  return host ? inner(host) - frame : Infinity
}
function measureFloors() {
  const row = strip.value?.scroller
  if (!row) return
  const next: Record<string, ItemSize> = {}
  const view = nodeWindow(row)
  for (const item of row.querySelectorAll<HTMLElement>("[data-pill-key]")) {
    const label = item.querySelector<HTMLElement>(":scope > [data-part=label]")
    if (!label) continue
    const style = view.getComputedStyle(item)
    const flow = [...item.children].filter((child) => child !== label && view.getComputedStyle(child).position !== "absolute")
    const others = flow.reduce((sum, child) => sum + child.getBoundingClientRect().width, 0)
    const gap = parseFloat(style.columnGap) || 0
    const pad = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0)
    next[item.dataset.pillKey!] = { pad, base: pad + others + gap * Math.max(0, flow.length - 1), gap: flow.length ? gap : 0, ...labelFloor(label), icon: !!item.querySelector(":scope > [data-part=icon]") }
  }
  const all = Object.values(next)
  const between = (parseFloat(view.getComputedStyle(row).columnGap) || 0) * Math.max(0, row.querySelectorAll("[data-pill-key]").length - 1)
  const growth = textGrowth(row)
  if (growth === 1) {
    textScale.value = 1
    twoLines.value = 0
  } else fitGrown(row, next, growth, between)
  const width = () => all.reduce((sum, size) => sum + Math.ceil(size.base + size.gap + size.label + 1), 0) + between
  iconOnly.value = all.some((size) => size.icon) && width() > room(row) + 0.5
  if (props.block && !iconOnly.value) {
    // Equal shares hold down to the three letters: past LABEL_FLOOR the longer labels give way, not the shares.
    const share = (room(row) - between) / Math.max(1, all.length)
    for (const size of all) size.label = Math.min(size.label, Math.max(size.stub, share - size.base - size.gap - 2))
  }
  // A label is cut to spare the row a scroll; a row that scrolls anyway shows them whole.
  if (growth === 1 && !iconOnly.value && width() > room(row) + 0.5) for (const size of all) size.label = size.full
  sizes.value = next
}
/** The narrowest a label gets on two lines (its whole width when it is one word). */
function foldedWidth(label: HTMLElement, text: string): number {
  const words = text.trim().split(/\s+/)
  return Math.min(...words.map((_, at) => Math.max(textWidth(label, words.slice(0, at).join(" ")), textWidth(label, words.slice(at).join(" ")))))
}
function fitGrown(row: HTMLElement, all: Record<string, ItemSize>, growth: number, between: number) {
  const drawn = textScale.value
  const items = [...row.querySelectorAll<HTMLElement>("[data-pill-key]")].flatMap((item) => {
    const size = all[item.dataset.pillKey!]
    const label = item.querySelector<HTMLElement>(":scope > [data-part=label]")
    if (!size || !label) return []
    const text = label.textContent ?? ""
    return [{ size, pad: size.pad / drawn, still: size.base - size.pad + size.gap + 3, line: textWidth(label, text) / drawn, folded: foldedWidth(label, text) / drawn }]
  })
  const free = room(row) - between - items.reduce((sum, item) => sum + item.still, 0)
  const fit = (width: "line" | "folded") => Math.floor((free / items.reduce((sum, item) => sum + item[width] + item.pad, 0)) * 100) / 100
  const least = 1 / growth
  const first = row.querySelector<HTMLElement>("[data-pill-key]")
  const usual = first ? Number.parseFloat(nodeWindow(row).getComputedStyle(first).fontSize) * least : 0
  const fold = fit("line") < least && fit("folded") >= least
  let scale = Math.min(1, Math.max(least, fit(fold ? "folded" : "line")))
  // A step this small is rounding, not a change.
  if (Math.abs(scale - drawn) <= 0.005) scale = drawn
  textScale.value = scale
  const bar = row.parentElement?.parentElement
  // The segments fill the bar, so what is left over is its padding and border.
  twoLines.value = fold && bar && first ? Math.ceil(bar.offsetHeight - first.offsetHeight + (usual / least) * scale * TWO_LINES) : 0
  for (const { size, pad, line, folded } of items) {
    size.base += pad * scale - size.pad
    size.label = size.stub = Math.ceil((fold ? folded : line) * scale) + 1
  }
}
const compact = (opt: SegmentedOption) => iconOnly.value && !!opt.icon && !!opt.label
function floorStyle(opt: SegmentedOption) {
  const size = sizes.value[opt.value]
  if (!size) return undefined
  const pad = textScale.value < 1 ? { paddingInline: `calc(${props.size === "lg" ? 1 : 0.75}rem * ${textScale.value})` } : undefined
  return { minWidth: `${Math.ceil(compact(opt) ? size.base : size.base + size.gap + size.label + 1)}px`, ...pad }
}

/* The segment that is on stays in view when the row scrolls: on a pick (eased) and on a resize (at once). */
function revealOn(smooth: boolean) {
  const value = props.modelValue
  // Asked for even while everything fits: the strip keeps it in view if a web font widens the row later.
  if (typeof value !== "string" || !strip.value) return
  strip.value.reveal(strip.value.scroller?.querySelector(`[data-pill-key="${CSS.escape(value)}"]`), { smooth })
}
watch(() => props.modelValue, () => void nextTick(() => revealOn(true)))
watch(() => [props.options.map((o) => `${o.value}|${o.label ?? ""}|${o.icon ?? ""}`).join(","), props.size], () => void nextTick(measureFloors))
/* A web font that arrives after mount widens the labels the floors were measured from. */
let fonts: FontFaceSet | null = null
const onFonts = () => measureFloors()
onMounted(() => {
  measureFloors()
  requestAnimationFrame(() => revealOn(false))
  const row = strip.value?.scroller
  fonts = row ? nodeWindow(row).document.fonts ?? null : null
  fonts?.addEventListener("loadingdone", onFonts)
})
onBeforeUnmount(() => fonts?.removeEventListener("loadingdone", onFonts))
useResizeObserver(() => strip.value?.scroller, () => {
  measureFloors()
  revealOn(false)
})
useResizeObserver(() => container.value, () => measureFloors())

usePaletteControl({ disabled: () => field.value.disabled })
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <ToggleGroupRoot
    :model-value="isMultiple ? (Array.isArray(modelValue) ? modelValue : []) : modelValue"
    :type="isMultiple ? 'multiple' : 'single'"
    :disabled="field.disabled"
    :aria-labelledby="field.labelId"
    :rovingFocus="true"
    :class="rootClass"
    :style="twoLines ? { minHeight: `${twoLines}px` } : undefined"
    v-bind="rest"
    :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
    :aria-invalid="field.invalid || undefined"
    @update:model-value="onChange"
    @pointerleave="hovered = null"
    @contextmenu="menuHost.onContextMenu"
  >
    <LpScrollStrip
      ref="strip"
      :inline="!block"
      :buttons="false"
      :class="mergeClass(ui.strip, block ? 'flex-1' : '')"
      :content-class="mergeClass('pointer-events-none -mx-1 -my-3 box-content h-full items-center gap-1 px-1 py-3 [--lp-strip-fade:2.5em]', jelly ? 'relative' : '')"
      data-part="strip"
    >
    <!-- The jelly pill: one box for the row, its edges on two springs. -->
    <span
      v-if="jelly && jellyPill.shown.value"
      class="pointer-events-none absolute z-0"
      :style="jellyPill.style.value"
      aria-hidden="true"
      data-lp-jelly-pill
    >
      <span :class="mergeClass(ui.pill, 'transition-colors duration-[var(--duration-medium)]', jellyTone)" data-part="pill" />
    </span>
    <LpTooltip v-for="opt in options" :key="opt.value" :content="opt.label" :disabled="!compact(opt)">
    <ToggleGroupItem
      :value="opt.value"
      :disabled="opt.disabled"
      :aria-label="opt.ariaLabel ?? (compact(opt) ? opt.label : opt.label ? undefined : opt.value)"
      :data-pill-key="opt.value"
      :class="mergeClass(ui.item, block ? 'flex-1' : '', size === 'lg' ? 'px-4' : 'px-3', hovered === opt.value ? 'text-ink' : '', isOn(opt.value) ? toneText(opt) : '')"
      :style="floorStyle(opt)"
      data-part="item"
      @pointerenter="onEnter(opt)"
      @pointerup="releaseFocusAfterPointer"
    >
      <!-- Several on: each carries its own pill, which fades in place. -->
      <span
        v-if="isMultiple"
        :class="mergeClass(ui.pill, 'transition-opacity duration-[var(--duration-fast)] ease-[var(--ease-emphasized)]', isOn(opt.value) ? 'opacity-100' : 'opacity-0', tonePill(opt))"
        aria-hidden="true"
        data-part="pill"
      />
      <!-- Sliding pill behind the active (or hovered) segment. -->
      <Motion
        v-else-if="!jelly && pillUnder(opt.value)"
        :layout-id="pillId"
        :transition="pillTransition"
        :class="mergeClass(ui.pill, 'transition-colors duration-[var(--duration-medium)]', isOn(opt.value) ? tonePill(opt) : '')"
        data-part="pill"
      />
      <span v-if="opt.icon" :class="ui.icon" data-part="icon">
        <LpIcon :name="opt.icon" :size="size === 'lg' ? 16 : 14" />
        <AttentionDot v-if="opt.dot && (!opt.label || compact(opt))" corner />
      </span>
      <span v-if="opt.label" :class="compact(opt) ? 'sr-only' : twoLines ? mergeClass(ui.label, 'whitespace-normal text-center leading-[1.1] text-clip') : ui.label" :style="textScale < 1 ? { fontSize: `${textScale}em` } : undefined" data-part="label">{{ opt.label }}</span>
      <AttentionDot v-if="opt.dot && opt.label && !compact(opt)" class="mt-1.5" />
    </ToggleGroupItem>
    </LpTooltip>
    </LpScrollStrip>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </ToggleGroupRoot>
  </FieldWrapper>
</template>
