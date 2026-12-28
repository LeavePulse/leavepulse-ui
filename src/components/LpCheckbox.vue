<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The checkbox's parts, for its `ui` prop, `lpConfig({ ui: { checkbox } })` and `[data-part]` CSS. */
export type CheckboxPart = "root" | "control" | "ink" | "mark" | "loader" | "text" | "description"
</script>

<script setup lang="ts">
/*
 * A box to tick, as reka's CheckboxRoot with the kit's field wiring (label,
 * description, error, palette) and an optional `action` that saves it.
 *
 * Ticking is a short sequence, all CSS: the ink fills the box from its centre
 * on a springy curve, the box swells once (to about 1.08) as the ink lands,
 * then the tick draws itself in (DrawnMark, shared with the copy button).
 * Unticking runs it backwards: the tick is rubbed out, then the ink drains
 * back to the centre. The mixed state draws a dash the same way, and a mixed
 * box becoming ticked turns its dash into the tick. Under reduced motion each
 * state is simply there. The colours are the theme's: brand ink, inverse mark.
 */
import FieldWrapper from "./FieldWrapper.vue"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
import { CheckboxRoot } from "reka-ui"
import { computed, ref, useId, useSlots } from "vue"
import DrawnMark from "./DrawnMark.vue"
import LpLoader from "./LpLoader.vue"
import { isAttrOn, mergeDescribedBy, ownRequiredMark, useField, useOwnField } from "../composables/useField"
import { useOptimisticToggle } from "../composables/useOptimisticToggle"
import { useMergedAttrs, mergeClass } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import { FIRST_LINE } from "./options"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

const props = withDefaults(defineProps<{
    /** Contextual palette metadata; false excludes this control. */
    palette?: PaletteControlOptions
  modelValue?: boolean
  /** Mixed state (e.g. a "select all" with a partial selection). Shows a dash. */
  indeterminate?: boolean
  disabled?: boolean
  /** A message under the control, as on LpInput: it marks it invalid and shows under it (what `form.field()` hands it). */
  error?: string
  /** Marks it invalid without a message of its own (what `form.field()` hands it beside `error`). */
  invalid?: boolean
  label?: string
  /** Secondary line under the label, as on LpSwitch. The `description` slot replaces it (a line with a link). */
  description?: string
  id?: string
  name?: string
  /**
   * Saves the new state, as LpSwitch's `action`: the box ticks at once and
   * spins while this runs; a failure unticks it and becomes an error toast
   * (or the `error` event, when the app listens). From the mixed state,
   * `v-model:indeterminate` gets it back as well.
   */
  action?: (value: boolean) => unknown
  /**
   * Class overrides per part: root (the label row), control (the box), ink (the
   * fill that grows from the centre), mark (the tick or dash), loader (the spinner
   * while `action` runs), text (the label and description column), description.
   */
  ui?: UiOverrides<CheckboxPart>
  /**
   * The right-click menu (also Shift+F10 / the menu key): Toggle, Reset to
   * default. False leaves the browser's own menu. Inside something with a menu
   * of its own (a checkbox group, a table row) the box leaves it to that one.
   */
  menu?: boolean
  /** The app's own items, below the box's. */
  menuItems?: ContextMenuItemDef[]
  /** Marks the label (a red *) and the control (aria-required); inside a required LpFormField with a label, the field's mark stands alone. */
  required?: boolean
  /** What the menu's "Reset to default" puts back. Default: unticked. */
  defaultValue?: boolean
}>(), { palette: undefined, ui: undefined, menu: true })
const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void
  (e: "update:indeterminate", value: boolean): void
  (e: "change", value: boolean): void
  /** The `action` finished. */
  (e: "done", value: boolean): void
  /** The `action` failed and the box went back. Listening turns the kit's own toast off. */
  (e: "error", error: unknown): void
}>()

// The muted line can be markup (a link to the terms), so the slot counts as one too.
const slots = useSlots()
const hasDescription = computed(() => !!(props.description || slots.description))

// The box was mixed when this save began: a boolean rollback cannot say so.
let wasMixed = false
const { pending, set } = useOptimisticToggle(() => props.action, emit, () => {
  if (wasMixed) emit("update:indeterminate", true)
})

// The swell is a one-off on a tick given by hand, not a state: a box that
// mounts ticked, or is ticked by the app, just shows it.
const swell = ref(false)

function onUpdate(v: boolean | "indeterminate") {
  const checked = v === true
  if (pending.value) return
  swell.value = checked
  wasMixed = !!props.indeterminate
  if (wasMixed) emit("update:indeterminate", false)
  void set(checked)
  emit("change", checked)
}


// The label sits a fixed distance from the box; a dense list of options needs that closer.
// With a description the box aligns with the first line rather than the middle of two.
const ui = useUi<CheckboxPart>(
  "checkbox",
  () => ({
    root: "group/check inline-flex cursor-pointer gap-2 text-sm text-ink",
    control:
      "lp-check lp-tap relative flex size-[18px] shrink-0 items-center justify-center rounded-[min(5px,var(--radius-control))] border border-line-strong bg-surface-soft outline-none lp-press not-data-[state=checked]:not-data-[state=indeterminate]:group-hover/check:border-brand active:scale-90 motion-reduce:active:scale-100 focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:border-transparent data-[state=indeterminate]:border-transparent disabled:cursor-not-allowed disabled:opacity-55",
    ink: "lp-check__ink pointer-events-none absolute -inset-px rounded-[inherit] bg-brand",
    mark: "relative size-[13px] text-ink-inverse",
    loader: "absolute text-[12px]",
    text: "flex min-w-0 flex-col",
    description: "text-xs text-muted",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() =>
  mergeClass(ui.value.root, hasDescription.value ? "items-start" : "items-center"), () => ownAttrs())

/*
 * The box is the control, so what describes it (aria-*, name, title) goes to
 * the box, as on LpSwitch: on the <label> a reader never hears it. Focus does
 * not bubble, so its listeners go there too. The other listeners stay on the
 * label, the whole hit area: a press on the text must reach them as well.
 */
const FOCUS_LISTENER = /^on(Focus|Blur)/
const LISTENER = /^on[A-Z]/
const parts = computed(() => {
  const label: Record<string, unknown> = {}
  const control: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(rest.value)) {
    const onLabel = key === "style" || (LISTENER.test(key) && !FOCUS_LISTENER.test(key))
    if (onLabel) label[key] = value
    else control[key] = value
  }
  return { label, control }
})

const { field, wrapper, ownAttrs } = useOwnField(() => ({ error: props.error, invalid: props.invalid, id: props.id,
  required: (props.required || isAttrOn(rest.value.required)),
  disabled: props.disabled,
}))
const descriptionId = `${useId()}-description`
const describedBy = computed(() =>
  mergeDescribedBy(rest.value["aria-describedby"], hasDescription.value ? descriptionId : undefined, field.value.describedBy),
)
// `required` marks the label as LpFormField marks its own; the box says aria-required.
const outerField = useField()
const labelled = computed(() => !!(props.label || slots.default))
const requiredMark = computed(() => ownRequiredMark((props.required || isAttrOn(rest.value.required)), labelled.value, outerField?.value))
// The error under a labelled box starts where the words do (box 18px + gap-2), not under the box.
const MESSAGE_INSET = "ps-[calc(18px+0.5rem)]"

function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  return [
    m.toggleItem(() => onUpdate(!props.modelValue)),
    m.resetItem(() => onUpdate(!!props.defaultValue), !props.indeterminate && !!props.modelValue === !!props.defaultValue),
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event, true)
    return target && (props.menu && !field.value.disabled && !pending.value) ? target : null
  },
  (m) => ({ title: props.label, items: joinMenus(menuFor(m), props.menuItems) }),
)

usePaletteControl({ label: () => props.label, disabled: () => field.value.disabled || pending.value, editorProps: () => ({ action: undefined, 'onUpdate:modelValue': onUpdate, onChange: undefined }) })
</script>

<template>
  <FieldWrapper v-bind="wrapper" :message-inset="labelled || hasDescription ? MESSAGE_INSET : undefined">
  <label
    :class="rootClass"
    data-lp-checkbox
    data-part="root"
    v-bind="parts.label"
    @contextmenu="menuHost.onContextMenu">
    <CheckboxRoot
      v-bind="parts.control"
      :id="field.id"
      :name="name"
      :model-value="indeterminate ? 'indeterminate' : modelValue"
      :disabled="field.disabled"
      :required="field.required"
      :aria-describedby="describedBy"
      :aria-invalid="field.invalid || undefined"
      :aria-busy="pending || undefined"
      :class="[ui.control, hasDescription && FIRST_LINE.control]"
      data-part="control"
      :data-swell="swell || undefined"
      @update:model-value="onUpdate"
      @animationend.self="swell = false"
    >
      <!-- The ink: the box's fill, grown from its centre. -->
      <span aria-hidden="true" :class="ui.ink" data-part="ink" />
      <DrawnMark
        :mark="indeterminate ? 'dash' : modelValue ? 'check' : null"
        :stroke="2.75"
        :class="[ui.mark, pending && 'opacity-0']"
        data-part="mark"
      />
      <!-- At once, since the check already gave way to it, and hidden from
           screen readers: the box says aria-busy, and a "Loading…" inside it
           would become part of its name. -->
      <LpLoader
        v-if="pending"
        size="inline"
        :delay="0"
        aria-hidden="true"
        :class="[ui.loader, modelValue ? 'text-ink-inverse' : 'text-muted']"
        data-part="loader"
      />
    </CheckboxRoot>
    <!-- The required mark keeps to the label's line, so it and the words share one box. -->
    <span v-if="hasDescription" :class="ui.text" data-part="text">
      <span v-if="requiredMark"><slot>{{ label }}</slot><span class="text-danger" aria-hidden="true">*</span></span>
      <slot v-else>{{ label }}</slot>
      <!-- A link inside follows itself: a click on interactive content in a
           <label> does not reach the box. -->
      <span :id="descriptionId" :class="ui.description" data-part="description"><slot name="description">{{ description }}</slot></span>
    </span>
    <span v-else-if="requiredMark"><slot>{{ label }}</slot><span class="text-danger" aria-hidden="true">*</span></span>
    <slot v-else>{{ label }}</slot>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </label>
  </FieldWrapper>
</template>

<style scoped>
/* Ticking: the ink springs out from the centre; the tick waits for it. */
.lp-check__ink {
  scale: 0;
  transition: scale var(--duration-fast) var(--ease-emphasized) calc(var(--duration-fast) * 0.5);
}
.lp-check[data-state="checked"] .lp-check__ink,
.lp-check[data-state="indeterminate"] .lp-check__ink {
  scale: 1;
  transition: scale var(--duration-medium) var(--ease-spring);
}
.lp-check {
  --draw-delay: calc(var(--duration-fast) * 0.6);
}
/* Once, as the ink lands. `transform`, so it composes with the press's `scale`. */
.lp-check[data-swell] {
  animation: lp-check-swell var(--duration-medium) var(--ease-emphasized) calc(var(--duration-fast) * 0.3);
}
@keyframes lp-check-swell {
  45% {
    transform: scale(1.08);
  }
}
@media (prefers-reduced-motion: reduce) {
  .lp-check__ink,
  .lp-check[data-state] .lp-check__ink {
    transition: none;
  }
  .lp-check[data-swell] {
    animation: none;
  }
}
</style>
