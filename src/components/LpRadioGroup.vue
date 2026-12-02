<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The radio group's parts, for its `ui` prop, `lpConfig({ ui: { radioGroup } })` and `[data-part]` CSS. */
export type RadioGroupPart = "root" | "option" | "control" | "indicator" | "dot" | "icon" | "text" | "description" | "end"
</script>

<script setup lang="ts">
import { CHOICE_CARD, CHOICE_GRID } from "./options"
import FieldWrapper from "./FieldWrapper.vue"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
import { RadioGroupIndicator, RadioGroupItem, RadioGroupRoot } from "reka-ui"
import { useId } from "vue"
import { useOwnField, mergeDescribedBy } from "../composables/useField"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpIcon from "./LpIcon.vue"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import type { LpOptionBase } from "./options"

export interface RadioOption extends LpOptionBase<string> {
  label: string
}

// `options` renders rows of label, optional icon and a muted description line;
// a disabled option stays visible but cannot be picked. For anything richer
// (badges, custom layout) pass <LpRadio> children in the default slot instead —
// they share the same RadioGroupRoot, so selection still flows through v-model.
const props = withDefaults(defineProps<{ palette?: PaletteControlOptions; modelValue?: string; options?: RadioOption[]; disabled?: boolean
  /** A message under the group, as on LpInput: it marks it invalid and shows under it (what `form.field()` hands it). */
  error?: string
  /** Marks it invalid without a message of its own (what `form.field()` hands it beside `error`). */
  invalid?: boolean
  /**
   * `cards` lays the options out as selectable cards (icon, title, description),
   * for a choice that deserves a look at each: a server type, a plan, a runtime.
   */
  variant?: "list" | "cards"
  /**
   * Class overrides per part: root (the group), option (one option's row or card),
   * control (the round box), indicator (what holds the dot), dot (the filled centre),
   * icon, text (the label and description column), description, end (the `option-end` slot).
   */
  ui?: UiOverrides<RadioGroupPart>
  /**
   * The right-click menu (also Shift+F10 / the menu key): the options as
   * one-of items, Copy (the picked option's name), Reset to default. False
   * leaves the browser's own menu. Words: scope "menu".
   */
  menu?: boolean
  /** The app's own items, below the group's. */
  menuItems?: ContextMenuItemDef[]
  /** What the menu's "Reset to default" puts back. */
  defaultValue?: string }>(), { palette: undefined, variant: "list", ui: undefined, menu: true })
const emit = defineEmits<{ (e: "update:modelValue", value: string): void }>()

function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  const picked = props.options?.find((o) => o.value === props.modelValue)
  const reset = props.defaultValue
  return [
    ...m.choiceItems(props.options ?? [], (v) => v === props.modelValue, (v) => emit("update:modelValue", v)),
    { ...m.copyItem(picked?.label ?? props.modelValue ?? ""), separatorBefore: !!props.options?.length },
    ...(reset === undefined ? [] : [m.resetItem(() => emit("update:modelValue", reset), props.modelValue === reset)]),
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu && !field.value.disabled) ? target : null
  },
  (m) => joinMenus(menuFor(m), props.menuItems),
)

const { field, wrapper, ownAttrs } = useOwnField(() => ({ invalid: props.invalid, error: props.error, disabled: props.disabled }))
const uid = useId()

const ui = useUi<RadioGroupPart>(
  "radioGroup",
  () => ({
    root: props.variant === "cards" ? CHOICE_GRID : "flex flex-col gap-2",
    option: "group/radio inline-flex gap-2 text-sm text-ink",
    control:
      "lp-tap flex size-[18px] shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface-soft outline-none lp-press not-data-[state=checked]:group-hover/radio:border-brand active:scale-90 motion-reduce:active:scale-100 focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:border-brand disabled:cursor-not-allowed disabled:opacity-55",
    indicator: "flex data-[state=checked]:animate-[indicator-in_140ms_var(--ease-emphasized)]",
    dot: "size-2 rounded-full bg-brand",
    icon: "shrink-0 text-muted",
    text: "flex min-w-0 flex-col",
    description: "text-xs text-muted",
    end: "ms-auto flex shrink-0 items-center self-center",
  }),
  () => props.ui,
)

// A radio group stacks with a fixed gap; a dense settings list needs it smaller, and a horizontal layout needs it gone.
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root, () => ownAttrs())

usePaletteControl({ disabled: () => field.value.disabled })

/*
 * Selection follows focus on the arrows, as native radios do. reka does it only
 * while the arrow is still held when its focus lands, so a quick tap (or a
 * key event sent by a tool) moved focus without picking.
 */
const ARROWS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]
function followFocus(event: KeyboardEvent) {
  if (!ARROWS.includes(event.key)) return
  const root = event.currentTarget as HTMLElement
  setTimeout(() => {
    const el = root.ownerDocument.activeElement as HTMLElement | null
    if (el && root.contains(el) && el.getAttribute("role") === "radio" && el.getAttribute("aria-checked") !== "true") el.click()
  }, 0)
}
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <RadioGroupRoot
    :model-value="modelValue"
    :disabled="field.disabled"
    :required="field.required"
    :aria-labelledby="field.labelId"
    :aria-invalid="field.invalid || undefined"
    :class="rootClass"
    data-lp-radio-group
    data-part="root"
    v-bind="rest"
    :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
    @update:model-value="(v) => $emit('update:modelValue', v as string)"
    @keydown="followFocus"
    @contextmenu="menuHost.onContextMenu"
  >
    <slot>
      <!-- With a description the radio lines up with the label's first line,
           not with the middle of the two. -->
      <label
        v-for="(opt, i) in options"
        :key="opt.value"
        data-part="option"
        :class="[
          ui.option,
          variant === 'cards'
            ? CHOICE_CARD
            : '',
          opt.description || variant === 'cards' ? 'items-start' : 'items-center',
          opt.disabled ? 'cursor-not-allowed text-muted' : field.disabled ? 'cursor-not-allowed' : 'cursor-pointer',
        ]"
      >
        <RadioGroupItem
          :value="opt.value"
          :disabled="opt.disabled"
          :aria-describedby="opt.description ? `${uid}-${i}-desc` : undefined"
          :class="[ui.control, opt.description ? 'mt-px' : '']"
          data-part="control"
        >
          <RadioGroupIndicator :class="ui.indicator" data-part="indicator">
            <span :class="ui.dot" data-part="dot" />
          </RadioGroupIndicator>
        </RadioGroupItem>
        <LpIcon v-if="opt.icon" :name="opt.icon" :size="16" :class="[ui.icon, opt.description ? 'mt-0.5' : '']" data-part="icon" />
        <span v-if="opt.description" :class="ui.text" data-part="text">
          <span>{{ opt.label }}</span>
          <span :id="`${uid}-${i}-desc`" :class="ui.description" data-part="description">{{ opt.description }}</span>
        </span>
        <template v-else>{{ opt.label }}</template>
        <!-- Something of the option's own at the end of its row: a preview, a price. -->
        <span v-if="$slots['option-end']" :class="ui.end" data-part="end"><slot name="option-end" :option="opt" /></span>
      </label>
    </slot>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </RadioGroupRoot>
  </FieldWrapper>
</template>
