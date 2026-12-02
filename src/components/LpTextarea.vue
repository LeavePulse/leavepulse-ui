<script lang="ts">
export default { inheritAttrs: false }

/** The textarea's parts, for its `ui` prop, `lpConfig({ ui: { textarea } })` and `[data-part]` CSS. */
export type TextareaPart =
  | "control"
  | "counter"
  | "frame"
  | "files"
  | "file"
  | "thumb"
  | "fileIcon"
  | "fileName"
  | "fileSize"
  | "remove"
  | "attach"
  | "drop"

/** Wording of LpTextarea's attachments. */
export type TextareaLabels = {
  /** The paperclip. */
  attach: string
  /** A file chip's remove button: "Remove {name}". */
  remove: string
  /** Shown over the box while files are dragged onto it. */
  drop: string
}
</script>

<script setup lang="ts">
import { nodeWindow } from "../composables/realm"
import { usePaletteControl, type PaletteControlOptions } from "../composables/usePaletteCommands"
import { computed, nextTick, onMounted, ref, useAttrs, useId, watch } from "vue"
import { wrapsItself, useField, fieldWrapperBinds, useFieldControl, mergeDescribedBy } from "../composables/useField"
import { mergeClass } from "../composables/useMergedClass"
import FieldWrapper from "./FieldWrapper.vue"
import CharCounter from "./CharCounter.vue"
import { useTextHistory } from "../composables/useTextHistory"
import { useFieldDraft } from "../composables/useFormDraft"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useAttachments } from "../composables/useAttachments"
import type { FileRejection } from "../composables/useFileDrop"
import { useLabels } from "../composables/useLpConfig"
import FileChips from "./FileChips.vue"
import { FILE_CHIPS_UI } from "./FileChips.vue"
import LpButton from "./LpButton.vue"
import LpCollapse from "./LpCollapse.vue"
import LpIcon from "./LpIcon.vue"
import LpTooltip from "./LpTooltip.vue"

const props = withDefaults(defineProps<{
    /** Contextual palette metadata; false excludes this control. */
    palette?: PaletteControlOptions
  modelValue?: string
  placeholder?: string
  rows?: number
  invalid?: boolean
  disabled?: boolean
  label?: string
  hint?: string
  error?: string
  /**
   * Marks the label with the required indicator; the attribute still reaches
   * the <textarea> for native validation.
   */
  required?: boolean
  /**
   * Grows with what is typed, wrapped lines included, from `rows` up to
   * `maxRows`, then scrolls; the drag handle goes, since the height is the
   * text's. For a composer, where a fixed box is either cramped or empty.
   */
  autosize?: boolean
  maxRows?: number
  /** Count characters as they are typed, "n/max" with the `maxlength` attribute, under the box. */
  counter?: boolean
  /**
   * Keep what is typed across a reload under this key (the kit's storage):
   * a half-written message or note survives a refresh. Handed back when the
   * field mounts empty; dropped once it is empty again (sent or cleared).
   */
  draftKey?: string
  /**
   * Files can be attached: pasted, dropped on the box or picked with the
   * paperclip in its corner, and listed under it as chips (`v-model:files`).
   */
  attachments?: boolean
  /**
   * Where attached files show. `below`: chips under the box. `inside`: the
   * box's frame takes in the chips above the text, so the pictures sit in the
   * field with the words, as in a message composer.
   */
  attachmentsPlace?: "below" | "inside"
  /** Same syntax as a file input's: "image/*", ".pdf,.txt". Checked on a paste and a drop too. */
  accept?: string
  /** Largest file attached, in bytes; bigger ones are `rejected`. */
  maxBytes?: number
  maxFiles?: number
  labels?: Partial<TextareaLabels>
  /**
   * Class overrides per part: control (the <textarea>), counter (the row
   * holding the character count). With `attachments`: files (the row of
   * chips), file (one chip), thumb (an image's preview), fileIcon (the icon of
   * a file that is not an image), fileName, fileSize, remove (a chip's remove
   * button), attach (the paperclip), drop (the overlay while files are dragged
   * over), frame (with `attachments`, the frame around the text, and the chips too when `attachmentsPlace="inside"`). The label and messages are LpFormField's.
   */
  ui?: UiOverrides<TextareaPart>
}>(), { palette: undefined, maxRows: 8, maxFiles: 10, attachmentsPlace: "below", ui: undefined })

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void
  /** Files refused by `accept` or `maxBytes`, and why (as LpDropzone's). */
  (e: "rejected", reason: FileRejection[]): void
}>()
const files = defineModel<File[]>("files", { default: () => [] })

const outerFieldOf = useField()
const hasField = computed(() => wrapsItself(props, outerFieldOf))

// class/style lay out the field when there is one, and style the <textarea>
// when it stands alone; every other attr (name, maxlength, autofocus, @blur…)
// belongs to the <textarea> itself.
const attrs = useAttrs()
const textareaAttrs = computed(() => {
  const { class: _c, style: _s, ...rest } = attrs
  return rest
})

const field = useFieldControl(() => ({
  wrapped: hasField.value,
  hasMessage: !!props.error || !!props.hint,
  id: typeof attrs.id === "string" ? attrs.id : undefined,
  invalid: props.invalid || !!props.error,
  required: props.required,
  disabled: props.disabled,
}))

const maxLength = computed(() => {
  const raw = attrs.maxlength ?? attrs.maxLength
  const n = Number(raw)
  return raw != null && Number.isFinite(n) && n > 0 ? n : undefined
})
const counterId = `${useId()}-counter`

const box = ref<HTMLTextAreaElement | null>(null)
// Ctrl+Z that always works, a value set from outside included (see useTextHistory).
useTextHistory(box, { value: () => props.modelValue ?? "", enabled: () => !field.value.disabled && attrs.readonly === undefined })
// A draft kept across a reload, with `draftKey`.
useFieldDraft({ key: () => props.draftKey, value: () => props.modelValue, restore: (text) => emit("update:modelValue", text) })

// Measured rather than styled with `field-sizing: content`, which WebKit does
// not have: an app in a WebKitGTK window would keep a fixed box.
function fit() {
  const el = box.value
  if (!props.autosize || !el) return
  const style = nodeWindow(el).getComputedStyle(el)
  const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.4
  const borders = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
  const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
  el.style.height = "auto"
  const max = line * props.maxRows + padding + borders
  el.style.height = `${Math.min(el.scrollHeight + borders, max)}px`
  el.style.overflowY = el.scrollHeight + borders > max + 1 ? "auto" : "hidden"
}
watch(() => props.modelValue, () => nextTick(fit))
onMounted(fit)

defineExpose({ el: box, fit })

/* Attachments, the same as LpChatComposer's (useAttachments, FileChips). */
const labels = useLabels<TextareaLabels>(
  "textarea",
  { attach: "Attach files", remove: "Remove {name}", drop: "Drop files to attach" },
  () => props.labels,
)
const attach = useAttachments(files, {
  accept: () => props.accept,
  maxBytes: () => props.maxBytes,
  maxFiles: () => props.maxFiles,
  enabled: () => !!props.attachments && !field.value.disabled && attrs.readonly === undefined,
  onRejected: (refused) => emit("rejected", refused),
})
const { dragging, full } = attach
function removeFile(file: File) {
  attach.remove(file)
  // The chip that held focus is gone; the text is where writing goes on.
  void nextTick(() => box.value?.focus())
}
// Backspace in an empty box takes the last file back, as a tag input does with its last tag.
function onKeydown(event: KeyboardEvent) {
  if (!props.attachments || event.key !== "Backspace" || event.ctrlKey || event.metaKey || event.altKey) return
  if ((props.modelValue ?? "") !== "" || !files.value.length || field.value.disabled) return
  event.preventDefault()
  attach.remove(files.value[files.value.length - 1]!)
}

const ui = useUi<TextareaPart>(
  "textarea",
  () => ({
    control: mergeClass(
      props.autosize ? "w-full resize-none" : "w-full resize-y",
      "lp-entry rounded-control border bg-surface-soft px-3 py-2 text-sm text-ink outline-none transition-colors duration-[var(--duration-fast)] placeholder:text-muted focus:border-brand focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-55",
      field.value.invalid ? "border-danger focus:border-danger focus:ring-danger-soft" : "border-line",
    ),
    counter: "mt-1 flex justify-end",
    // With attachments: the frame around the text (and, `inside`, the chips), wearing the box's border, fill and focus ring.
    frame: mergeClass(
      "relative flex flex-col rounded-control border bg-surface-soft transition-[border-color,background-color,box-shadow] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none focus-within:border-brand focus-within:ring-2 focus-within:ring-ring",
      field.value.invalid ? "border-danger focus-within:border-danger focus-within:ring-danger-soft" : "border-line",
    ),
    ...FILE_CHIPS_UI,
    attach: "absolute bottom-1 end-1 size-7 text-muted hover:text-ink",
    drop: "pointer-events-none absolute inset-0 grid place-items-center rounded-control border-2 border-dashed border-brand bg-brand/10 text-sm font-medium text-brand backdrop-blur-[1px]",
  }),
  () => props.ui,
)

// With attachments the box, its paperclip and its chips go together, and a
// standalone textarea's class and style lay out that whole group instead.
const inside = computed(() => props.attachments && props.attachmentsPlace === "inside")
const textareaClass = computed(() =>
  props.attachments
    ? // The frame is the field, wherever the chips sit: the box itself goes bare.
      mergeClass(ui.value.control, "pe-10 border-0 bg-transparent focus:ring-0 focus:border-transparent")
    : mergeClass(ui.value.control, hasField.value ? "" : (attrs.class as string)),
)
const boxBinds = computed(() => ({
  ...textareaAttrs.value,
  id: field.value.id,
  value: props.modelValue,
  placeholder: props.placeholder,
  rows: props.rows ?? 4,
  disabled: field.value.disabled,
  required: field.value.required || undefined,
  "aria-invalid": field.value.invalid || undefined,
  "aria-describedby": mergeDescribedBy(attrs["aria-describedby"], field.value.describedBy, props.counter ? counterId : undefined),
  class: textareaClass.value,
  "data-lp-textarea": "",
  "data-part": "control",
  style: hasField.value || props.attachments ? undefined : (attrs.style as never),
}))

usePaletteControl({ label: () => props.label, disabled: () => field.value.disabled, invalid: () => field.value.invalid, editorProps: () => ({ label: undefined, hint: undefined, error: undefined }) })
</script>

<template>
  <FieldWrapper
    v-bind="fieldWrapperBinds(hasField, field, $props, attrs)"
  >
    <textarea
      v-if="!attachments"
      ref="box"
      v-bind="boxBinds"
      @input="$emit('update:modelValue', ($event.target as HTMLTextAreaElement).value); fit()"
    />
    <div
      v-else
      class="flex w-full flex-col"
      :class="hasField ? undefined : (attrs.class as string)"
      :style="hasField ? undefined : (attrs.style as never)"
      data-lp-textarea-attachments
    >
      <div
        :class="ui.frame"
        data-part="frame"
        @dragenter="attach.onDragOver"
        @dragover="attach.onDragOver"
        @dragleave="attach.onDragLeave"
        @drop="attach.onDrop"
      >
        <!-- Both rows stay mounted: switching attachmentsPlace folds one shut
             as the other opens, so the chips leave one place and arrive in the
             other and the field's height eases between the two. -->
        <FileChips
          :shown="inside"
          :files="files"
          :ui="ui"
          :preview="attach.preview"
          :remove-label="labels.remove"
          class="px-2 pt-2"
          data-lp-textarea-files
          :data-place="inside ? 'inside' : undefined"
          @remove="removeFile"
          @replace="attach.replace"
        />
        <textarea
          ref="box"
          v-bind="boxBinds"
          @input="$emit('update:modelValue', ($event.target as HTMLTextAreaElement).value); fit()"
          @paste="attach.onPaste"
          @keydown="onKeydown"
        />
        <LpTooltip :content="labels.attach" label>
          <LpButton
            variant="ghost" size="xs" square
            :class="ui.attach"
            data-part="attach"
            :aria-label="labels.attach"
            :disabled="field.disabled || full"
            data-lp-textarea-attach
            @click="attach.pick(box)"
          >
            <LpIcon name="lucide:paperclip" :size="16" />
          </LpButton>
        </LpTooltip>
        <Transition
          enter-active-class="transition-opacity duration-[var(--duration-fast)]"
          enter-from-class="opacity-0"
          leave-active-class="transition-opacity duration-[var(--duration-fast)]"
          leave-to-class="opacity-0"
        >
          <div v-if="dragging" data-part="drop" :class="ui.drop" data-lp-textarea-drop>
            <span class="flex items-center gap-2"><LpIcon name="lucide:upload" :size="16" /> {{ labels.drop }}</span>
          </div>
        </Transition>
      </div>
      <FileChips
        :shown="!inside"
        :files="files"
        :ui="ui"
        :preview="attach.preview"
        :remove-label="labels.remove"
        class="pt-1.5"
        data-lp-textarea-files
        :data-place="inside ? undefined : 'below'"
        @remove="removeFile"
        @replace="attach.replace"
      />
    </div>
    <!-- Folds away and back when `counter` is switched; flow-root keeps the
         counter's top margin inside the fold, so nothing jumps when it ends. -->
    <LpCollapse :open="counter" class="flow-root">
      <div :class="ui.counter" data-part="counter">
        <CharCounter :id="counterId" :value="modelValue" :max="maxLength" />
      </div>
    </LpCollapse>
  </FieldWrapper>
</template>
