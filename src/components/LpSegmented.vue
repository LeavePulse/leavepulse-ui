<script lang="ts">
// The consumer's `class` is merged into the root's own rather than appended to
// it, so opt out of the automatic pass-through that would add it a second
// time, unmerged.
export default { inheritAttrs: false }

/** LpSegmented's parts, for its `ui` prop, `lpConfig({ ui: { segmented } })` and `[data-part]` CSS. */
export type SegmentedPart = "root" | "item" | "pill" | "icon" | "label"
</script>

<script setup lang="ts" generic="Multiple extends boolean = false">
import FieldWrapper from "./FieldWrapper.vue"
import { CONTROL_SIZE } from "./controlSize"
import { isHTMLElement } from "../composables/useView"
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
 */
import { Motion } from "motion-v"
import { ToggleGroupItem, ToggleGroupRoot } from "reka-ui"
import { computed, ref, useId } from "vue"
import { useOwnField, mergeDescribedBy } from "../composables/useField"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useFillSelection } from "../looks/look"
import { toneLook } from "./tone"
import { usePillTransition } from "../composables/usePillTransition"
import { useJellyPill, usePillMode, type PillMode } from "../composables/useJellyPill"
import AttentionDot from "./AttentionDot.vue"
import LpIcon from "./LpIcon.vue"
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
    /** Stretch to fill the container with equal-width segments. */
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
    /** Classes for the parts: root, item, pill, icon, label. */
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
      fill.value ? "inline-flex items-center gap-1 rounded-control border border-transparent bg-surface-inset p-1" : "inline-flex items-center gap-1 rounded-control border border-line bg-surface-soft p-1",
      sizeCls[props.size],
      // `w-fit`, not left to the parent: in a column a flex item stretches, and
      // the options sat on the left of an empty bar (the theme studio met it).
      props.block ? "flex w-full" : "w-fit",
      jelly.value ? "relative" : "",
    ].join(" "),
    item: "lp-tap relative inline-flex h-full items-center justify-center gap-1.5 whitespace-nowrap rounded-inner font-medium outline-none lp-state focus-visible:ring-2 focus-visible:ring-ring data-[state=on]:text-ink data-[state=off]:text-muted data-[state=off]:hover:text-ink disabled:cursor-not-allowed disabled:opacity-55",
    pill: fill.value ? "absolute inset-0 z-0 rounded-inner border border-transparent bg-selected" : "absolute inset-0 z-0 rounded-inner border border-line bg-surface-raised shadow-sm",
    icon: "relative z-10 inline-flex shrink-0",
    label: "relative z-10",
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
const rootRef = ref<{ $el: HTMLElement } | null>(null)
const jellyKey = computed(() => {
  if (!jelly.value) return null
  const key = hovered.value ?? (typeof props.modelValue === "string" ? props.modelValue : null)
  return props.options.some((opt) => opt.value === key && !opt.disabled) ? key : null
})
const jellyPill = useJellyPill({ container: () => rootRef.value?.$el, key: () => jellyKey.value, enabled: () => jelly.value })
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

usePaletteControl({ disabled: () => field.value.disabled })
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <ToggleGroupRoot
    ref="rootRef"
    :model-value="isMultiple ? (Array.isArray(modelValue) ? modelValue : []) : modelValue"
    :type="isMultiple ? 'multiple' : 'single'"
    :disabled="field.disabled"
    :aria-labelledby="field.labelId"
    :rovingFocus="true"
    :class="rootClass"
    v-bind="rest"
    :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
    :aria-invalid="field.invalid || undefined"
    @update:model-value="onChange"
    @pointerleave="hovered = null"
    @contextmenu="menuHost.onContextMenu"
  >
    <!-- The jelly pill: one box for the bar, its edges on two springs. -->
    <span
      v-if="jelly && jellyPill.shown.value"
      class="pointer-events-none absolute z-0"
      :style="jellyPill.style.value"
      aria-hidden="true"
      data-lp-jelly-pill
    >
      <span :class="mergeClass(ui.pill, 'transition-colors duration-[var(--duration-medium)]', jellyTone)" data-part="pill" />
    </span>
    <ToggleGroupItem
      v-for="opt in options"
      :key="opt.value"
      :value="opt.value"
      :disabled="opt.disabled"
      :aria-label="opt.ariaLabel ?? (opt.label ? undefined : opt.value)"
      :data-pill-key="opt.value"
      :class="mergeClass(ui.item, block ? 'flex-1' : '', size === 'lg' ? 'px-4' : 'px-3', hovered === opt.value ? 'text-ink' : '', isOn(opt.value) ? toneText(opt) : '')"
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
        <AttentionDot v-if="opt.dot && !opt.label" corner />
      </span>
      <span v-if="opt.label" :class="ui.label" data-part="label">{{ opt.label }}</span>
      <AttentionDot v-if="opt.dot && opt.label" class="mt-1.5" />
    </ToggleGroupItem>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </ToggleGroupRoot>
  </FieldWrapper>
</template>
