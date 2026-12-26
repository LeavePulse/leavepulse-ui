<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The switch's parts, for its `ui` prop, `lpConfig({ ui: { switch } })` and `[data-part]` CSS. */
export type SwitchPart = "root" | "track" | "thumb" | "loader" | "label" | "description"
</script>

<script setup lang="ts">
import FieldWrapper from "./FieldWrapper.vue"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
import { computed, useId, useSlots } from "vue"
import { SwitchRoot, SwitchThumb } from "reka-ui"
import { isAttrOn, mergeDescribedBy, ownRequiredMark, useField, useOwnField } from "../composables/useField"
import { useOptimisticToggle } from "../composables/useOptimisticToggle"
import LpLoader from "./LpLoader.vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

const props = withDefaults(
  defineProps<{
    /** Contextual palette metadata; false excludes this control. */
    palette?: PaletteControlOptions
    modelValue?: boolean
    disabled?: boolean
    /** A message under the control, as on LpInput: it marks it invalid and shows under it (what `form.field()` hands it). */
    error?: string
    /** Marks it invalid without a message of its own (what `form.field()` hands it beside `error`). */
    invalid?: boolean
    label?: string
    /** Secondary line under the label. */
    description?: string
    /**
     * Where the text sits. `end` (default) reads like LpCheckbox: switch, then
     * text. `start` is the settings-row shape: text on the left, the switch
     * pushed to the right edge of the row.
     */
    labelPosition?: "start" | "end"
    /**
     * Saves the new state. The switch flips at once and shows a spinner in its
     * thumb while this runs; if it fails, the switch flips back and the error
     * becomes a toast (or the `error` event, when the app listens). A setting
     * stored on a server needs no busy flag or rollback of its own.
     */
    action?: (value: boolean) => unknown
    /**
     * Classes for the parts: root (the label row, when there is text; bare,
     * the track is the root), track (the rail), thumb (the knob), loader (the
     * spinner in the thumb while `action` runs), label (the text column),
     * description.
     */
    ui?: UiOverrides<SwitchPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): Toggle, Reset to
     * default. False leaves the browser's own menu. Inside something with a
     * menu of its own (a table row) the switch leaves it to that one.
     */
    menu?: boolean
    /** The app's own items, below the switch's. */
    menuItems?: ContextMenuItemDef[]
    /** Marks the label (a red *) and the control (aria-required); inside a required LpFormField with a label, the field's mark stands alone. */
    required?: boolean
    /** What the menu's "Reset to default" puts back. Default: off. */
    defaultValue?: boolean
  }>(),
  { palette: undefined, labelPosition: "end", menu: true },
)
const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void
  /** The `action` finished. */
  (e: "done", value: boolean): void
  /** The `action` failed and the switch went back. Listening turns the kit's own toast off. */
  (e: "error", error: unknown): void
}>()

const { pending, set } = useOptimisticToggle(() => props.action, emit)

// A given default slot counts as the name whether or not it renders anything:
// a slot that may come out empty leaves the switch unnamed, so pass `aria-label`.
const slots = useSlots()
const labelled = computed(() => Boolean(props.label || props.description || slots.default))

const TRACK =
  "lp-tap group/switch inline-flex h-5 w-9 shrink-0 items-center rounded-pill border border-line-strong bg-surface-soft px-0.5 outline-none lp-state focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:border-transparent data-[state=checked]:bg-brand disabled:cursor-not-allowed disabled:opacity-55"
const THUMB =
  "h-3.5 w-3.5 rounded-full bg-ink shadow transition-[translate,width,background-color] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] group-active/switch:w-5 group-data-[state=checked]/switch:translate-x-4 group-data-[state=checked]/switch:bg-ink-inverse group-data-[state=checked]/switch:group-active/switch:translate-x-2.5 motion-reduce:group-active/switch:w-3.5"

const ui = useUi<SwitchPart>(
  "switch",
  () => ({
    root:
      props.labelPosition === "start"
        ? "flex w-full cursor-pointer items-center justify-between gap-3 text-sm text-ink"
        : "inline-flex cursor-pointer items-center gap-2 text-sm text-ink",
    track: TRACK,
    thumb: `${THUMB} grid place-items-center`,
    loader: "text-[10px] text-ink-inverse group-data-[state=checked]/switch:text-ink",
    label: "flex min-w-0 flex-col",
    description: "text-xs text-muted",
  }),
  () => props.ui,
)

// Bare, the switch is the root, so a consumer asking for a bigger track must not
// have to depend on stylesheet order to get it. With text, the row is the root
// and the consumer's class lays out the row, as on LpCheckbox.
const { class: rootClass, attrs: rest } = useMergedAttrs(() => (labelled.value ? ui.value.root : ui.value.track), () => ownAttrs())

// Whatever is not class (name, aria-*, @focus…) belongs to the switch itself,
// labelled or not: on the label row it would land on the <label>.
// `required` arrives as an attribute, as on LpCheckbox: read here, or the
// field's own flag bound after `rest` would overwrite it with false.
const { field, wrapper, ownAttrs } = useOwnField(() => ({ invalid: props.invalid, error: props.error, id: typeof rest.value.id === "string" ? rest.value.id : undefined,
  required: (props.required || isAttrOn(rest.value.required)),
  disabled: props.disabled,
}))
// The label takes the mark LpFormField gives its own; the switch says aria-required.
const outerField = useField()
const requiredMark = computed(() => ownRequiredMark((props.required || isAttrOn(rest.value.required)), !!(props.label || slots.default), outerField?.value))
// With the words after the track, an error under them starts where they do
// (track w-9 + gap-2), as on LpCheckbox; text first already lines up.
const messageInset = computed(() => (labelled.value && props.labelPosition === "end" ? "ps-[calc(2.25rem+0.5rem)]" : undefined))
const descriptionId = `${useId()}-description`
const describedBy = computed(() =>
  mergeDescribedBy(rest.value["aria-describedby"], props.description && labelled.value ? descriptionId : undefined, field.value.describedBy),
)

function onUpdate(value: boolean) {
  void set(value)
}

function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  return [
    m.toggleItem(() => onUpdate(!props.modelValue)),
    m.resetItem(() => onUpdate(!!props.defaultValue), !!props.modelValue === !!props.defaultValue),
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event, true)
    return target && (props.menu && !field.value.disabled && !pending.value) ? target : null
  },
  (m) => ({ title: props.label, items: joinMenus(menuFor(m), props.menuItems) }),
)

usePaletteControl({ label: () => props.label, disabled: () => field.value.disabled || pending.value, editorProps: () => ({ action: undefined, 'onUpdate:modelValue': onUpdate }) })
</script>

<template>
  <FieldWrapper v-bind="wrapper" :message-inset="messageInset">
  <component
    :is="labelled ? 'label' : 'span'"
    :class="labelled ? [rootClass, field.disabled && 'cursor-not-allowed'] : 'contents'"
    :data-lp-switch="labelled ? '' : undefined"
    :data-part="labelled ? 'root' : undefined"
    @contextmenu="menuHost.onContextMenu"
  >
    <span v-if="labelled && labelPosition === 'start'" :class="ui.label" data-part="label">
      <span v-if="requiredMark"><slot>{{ label }}</slot><span class="text-danger" aria-hidden="true">*</span></span>
      <slot v-else>{{ label }}</slot>
      <span v-if="description" :id="descriptionId" :class="ui.description" data-part="description">{{ description }}</span>
    </span>
    <SwitchRoot
      data-part="track"
      v-bind="rest"
      :id="field.id"
      :model-value="modelValue"
      :disabled="field.disabled"
      :required="field.required"
      :aria-describedby="describedBy"
      :aria-invalid="field.invalid || undefined"
      :aria-busy="pending || undefined"
      :class="labelled ? ui.track : rootClass"
      :data-lp-switch="labelled ? undefined : ''"
      @update:model-value="onUpdate"
    >
      <SwitchThumb :class="ui.thumb" data-part="thumb">
        <!-- Hidden from screen readers: the switch itself says aria-busy, and
             a "Loading…" inside it would become part of its name. -->
        <LpLoader
          :active="pending"
          size="inline"
          aria-hidden="true"
          :class="ui.loader"
          data-part="loader"
        />
      </SwitchThumb>
    </SwitchRoot>
    <span v-if="labelled && labelPosition === 'end'" :class="ui.label" data-part="label">
      <span v-if="requiredMark"><slot>{{ label }}</slot><span class="text-danger" aria-hidden="true">*</span></span>
      <slot v-else>{{ label }}</slot>
      <span v-if="description" :id="descriptionId" :class="ui.description" data-part="description">{{ description }}</span>
    </span>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </component>
  </FieldWrapper>
</template>
