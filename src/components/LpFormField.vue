<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The field's parts, for its `ui` prop, `lpConfig({ ui: { formField } })` and `[data-part]` CSS. */
export type FormFieldPart = "root" | "label" | "control" | "message" | "hint" | "error"
</script>

<script setup lang="ts">
/*
 * Form-control wrapper: label + the control (default slot) + hint/error.
 * Error takes priority over hint. Uses reka Label for proper association.
 *
 * The message line eases its height (LpShift): validation messages arrive
 * and clear as the user types, and each one appearing under the control shoved
 * every field below it down a line. The control itself is left outside the
 * eased box, so the thing being typed into never moves.
 */
import { Label } from "reka-ui"
import { computed, ref, useId, useSlots } from "vue"
import LpFieldNotice from "./LpFieldNotice.vue"
import LpShift from "./LpShift.vue"
import { fieldMessageId, provideField } from "../composables/useField"
import { useFieldNotice } from "../composables/useFieldNotice"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    label?: string
    hint?: string
    error?: string
    required?: boolean
    /** Id of the control; generated when unset. The label points at it. */
    id?: string
    invalid?: boolean
    disabled?: boolean
    /**
     * `stacked`: the label above the control (the default). `horizontal`: the
     * label in a column beside it, the settings-page form, from `sm` up; the
     * column's width is `--lp-field-label` (12rem).
     */
    layout?: "stacked" | "horizontal"
    /** Classes for the field's parts: root, label, control, message (the box the hint or the error eases in), hint, error. */
    ui?: UiOverrides<FormFieldPart>
  }>(),
  { layout: "stacked" },
)

const generated = useId()
const id = computed(() => props.id ?? generated)
const messageId = computed(() => fieldMessageId(id.value))
const slots = useSlots()
const hasMessage = computed(() => !!props.error || !!props.hint || !!slots.hint)
const notice = useFieldNotice()
const noticeId = computed(() => `${id.value}-notice`)

// The control inside reads its id, description and states from here, so the
// label, the message line and aria-invalid stay tied to it without the
// consumer threading ids by hand.
provideField(
  computed(() => ({
    id: id.value,
    label: props.label,
    hint: props.hint,
    error: props.error,
    labelId: props.label ? `${id.value}-label` : undefined,
    describedBy:
      [hasMessage.value ? messageId.value : "", notice.message.value ? noticeId.value : ""]
        .filter(Boolean)
        .join(" ") || undefined,
    invalid: !!props.invalid || !!props.error,
    required: !!props.required,
    disabled: !!props.disabled,
    notify: notice.show,
    clearNotice: notice.clear,
  })),
)

defineExpose({ notify: notice.show, clearNotice: notice.clear })

// The field stacks label and control with a fixed gap; a denser form needs that gap smaller.
const horizontal = computed(() => props.layout === "horizontal")
const ui = useUi<FormFieldPart>(
  "formField",
  () => ({
    root: horizontal.value
      ? "grid min-w-0 gap-1.5 sm:grid-cols-[var(--lp-field-label,12rem)_minmax(0,1fr)] sm:gap-x-4"
      : "flex min-w-0 flex-col gap-1.5",
    // Beside the control, the label lines up with the control's text, not its top edge.
    label: ["text-sm font-medium text-ink", horizontal.value ? "sm:pt-2" : ""].join(" "),
    control: "relative",
    message: "",
    hint: "pt-1.5 text-xs text-muted transition-opacity duration-fast",
    error: "pt-1.5 text-xs text-danger transition-opacity duration-fast",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
/*
 * A label's `for` only focuses an element that can be labelled (an input, a
 * button, a select). Composite controls put the field id on a group or have no
 * single input (a time field's segments, a pin input's cells), so clicking the
 * label did nothing there. Then the label focuses the first focusable thing in
 * the control instead.
 */
const control = ref<HTMLElement | null>(null)
const LABELABLE = "input, button, select, textarea, meter, output, progress"
function focusControl() {
  const target = control.value?.ownerDocument.getElementById(id.value)
  if (target?.matches(LABELABLE)) return
  const first = control.value?.querySelector<HTMLElement>(
    'input:not([type="hidden"]):not([disabled]), button:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]',
  )
  first?.focus()
}

// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// `gap` covers label→control only; the message carries its own spacing.
// min-w-0 because a field is laid out by a form grid, whose children default
// to `min-width: auto` and so refuse to go narrower than the widest label or
// placeholder inside them — which is how a two-column form ended up wider
// than the phone holding it.
</script>

<template>
  <div
    :class="rootClass"
    :data-layout="layout"
    data-lp-form-field
    data-part="root"
    v-bind="rest">
    <!-- #label-end sits on the label's line, at its end: "Forgot password?", a counter, a help link. -->
    <div v-if="label || $slots.label || $slots['label-end']" class="flex min-w-0 items-baseline justify-between gap-2">
      <Label v-if="label || $slots.label" :id="`${id}-label`" :for="id" :class="ui.label" data-part="label" @click="focusControl">
        <slot name="label">{{ label }}</slot>
        <span v-if="required" class="text-danger">*</span>
      </Label>
      <slot name="label-end" />
    </div>
    <div v-else-if="horizontal" aria-hidden="true" />
    <div :class="horizontal ? 'min-w-0 sm:col-start-2' : 'contents'">

    <!-- The note from `notify` floats from here, over the message line below,
         so raising one never moves the form; the line fades out under it
         rather than showing through. -->
    <div ref="control" :class="ui.control" data-part="control">
      <slot :id="id" :describedBy="hasMessage ? messageId : undefined" />
      <LpFieldNotice :notice="notice" :id="noticeId" />
    </div>

    <!-- Swapping hint→error changes the text but not the height, so the eased
         box only ever moves when a message appears or clears.

         The gap that used to separate the message from the control is carried
         INSIDE the eased box as padding, not by the parent's `gap`: a flex gap
         applies to the wrapper whether or not it holds a message, which would
         leave every message-less field a row taller than before — and would be
         a step the easing could not cover, since it exists even at height 0. -->
    <LpShift axis="height" :class="ui.message" data-part="message">
      <p
        v-if="error"
        :id="messageId"
        :class="[ui.error, notice.message.value ? 'opacity-0' : '']"
        data-part="error"
      >
        <slot name="error" :error="error">{{ error }}</slot>
      </p>
      <!-- The hint is a slot as well as a prop: most are a sentence, but some
           carry a link or a unit in <code>, and a prop can only be text. Callers
           had been reaching for `#hint` on the assumption it existed — it
           rendered nothing, so the explanation silently went missing. -->
      <p
        v-else-if="hint || $slots.hint"
        :id="messageId"
        :class="[ui.hint, notice.message.value ? 'opacity-0' : '']"
        data-part="hint"
      >
        <slot name="hint">{{ hint }}</slot>
      </p>
    </LpShift>
    </div>
  </div>
</template>
