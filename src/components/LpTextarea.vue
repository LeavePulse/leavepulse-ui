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
  | "refusals"
  | "refused"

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
import { useWrapped, useField, fieldWrapperBinds, useFieldControl, mergeDescribedBy } from "../composables/useField"
import { useGivenClass } from "../composables/classMarks"
import { mergeClass } from "../composables/useMergedClass"
import FieldWrapper from "./FieldWrapper.vue"
import CharCounter from "./CharCounter.vue"
import { useTextHistory } from "../composables/useTextHistory"
import { FieldMenu, useFieldMenuHost } from "../composables/fieldMenuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useFieldDraft } from "../composables/useFormDraft"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useAttachments } from "../composables/useAttachments"
import type { FileRejection } from "../composables/useFileDrop"
import { useLabels } from "../composables/useLpConfig"
import FileChips from "./FileChips.vue"
import { FILE_CHIPS_UI } from "./FileChips.vue"
import FileRefusals, { FILE_REFUSALS_LABELS, FILE_REFUSALS_UI, type FileRefusalsLabels } from "./FileRefusals.vue"
import LpButton from "./LpButton.vue"
import LpCollapse from "./LpCollapse.vue"
import LpIcon from "./LpIcon.vue"
import LpTooltip from "./LpTooltip.vue"
import TextareaInline from "./TextareaInline.vue"
import FieldMentions, { type MentionLabels, type MentionPick, type MentionSource, type MentionSuggestion } from "./FieldMentions.vue"
import { inlineTextWithoutFiles } from "../editor/inlineText"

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
  /**
   * Count characters as they are typed, "n/max" with the `maxlength`
   * attribute: under the box, or with `attachments` inside its frame, at the
   * bottom end beside the paperclip, on a line of its own under the text.
   */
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
   * field with the words, as in a message composer. `inline`: the pictures
   * sit in the text itself, at the caret, like a word ("see [picture] here"),
   * which a <textarea> cannot draw: the box is an editor field, loaded on
   * first use (a plain textarea stands in until then). `v-model` stays a
   * string, each file in it as "[name]"; `v-model:files` holds the files in
   * the order the text does. A text set from outside gets its "[name]" back as
   * chips for the files in `files` of those names; any other "[...]" stays
   * text, and a file the text does not name keeps its chip at the end. Not
   * inline: Ctrl+Z of a value set from outside (the field's own undo works),
   * `maxlength` (counted, not enforced), the drop overlay (the frame goes
   * dashed instead), the chip parts (`file`, `thumb`… : inline chips keep
   * their own look) and the app-wide `control` part. Without `autosize` it
   * holds `rows` and scrolls. Switched at runtime, text and files stay:
   * leaving `inline` keeps the "[name]" in the text, coming back turns them
   * into chips again.
   */
  attachmentsPlace?: "below" | "inside" | "inline"
  /** Same syntax as a file input's: "image/*", ".pdf,.txt". Checked on a paste and a drop too. */
  accept?: string
  /** Largest file attached, in bytes; bigger ones are `rejected`. */
  maxBytes?: number
  /**
   * How many files may be attached. A file past it is refused (shown and said
   * as any refusal, `rejected` with cause "count") and the paperclip says the
   * limit is reached. Live: raised, more fit; lowered under the files already
   * attached, none is dropped: the last ones past it are marked over the limit
   * (and it is said) until enough are removed.
   */
  maxFiles?: number
  labels?: Partial<TextareaLabels>
  /** Wording of refused files and of the limit (the kit's `fileRefusals` labels, here for this field). */
  refusalLabels?: Partial<FileRefusalsLabels>
  /**
   * Class overrides per part: control (the <textarea>), counter (the row
   * holding the character count). With `attachments`: files (the row of
   * chips), file (one chip), thumb (an image's preview), fileIcon (the icon of
   * a file that is not an image), fileName, fileSize, remove (a chip's remove
   * button), attach (the paperclip), drop (the overlay while files are dragged
   * over), frame (with `attachments`, the frame around the text, and the chips too when `attachmentsPlace="inside"`),
   * refusals (the row of refused files on the frame's bottom edge), refused (one
   * refused file's chip). The label and messages are LpFormField's.
   */
  ui?: UiOverrides<TextareaPart>
  /**
   * The right-click menu (also Shift+F10 / the menu key): Undo, Redo, Cut,
   * Copy, Paste, Select all, Clear, Reset to default with `defaultValue`, and
   * "Attach file…" with `attachments`. False leaves the browser's own menu;
   * Shift+right-click shows the browser's one either way (spell-check).
   */
  menu?: boolean
  /** The app's own items, below the field's. */
  menuItems?: ContextMenuItemDef[]
  /** The text the menu's "Reset to default" puts back. */
  defaultValue?: string
  /**
   * Suggestions under the caret: a trigger character ("@", "#", ":") opens a
   * list of what its `search` finds for the words typed after it; ↑ ↓ walk
   * it, Enter or Tab put one in (as `insert` writes it), Escape closes it.
   * While it is open those keys are the list's, so a composer's Enter does
   * not send. Not with `attachmentsPlace="inline"`. `#mention` draws a row.
   */
  mentions?: MentionSource[]
  /** Wording of the suggestions (the kit's `mentions` labels, here for this field). */
  mentionLabels?: Partial<MentionLabels>
}>(), { palette: undefined, maxRows: 8, maxFiles: 10, attachmentsPlace: "below", ui: undefined, menu: true })

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void
  /** Files refused by `accept`, `maxBytes` or `maxFiles`, and why (as LpDropzone's). */
  (e: "rejected", reason: FileRejection[]): void
  /** A suggestion from `mentions` went into the text. */
  (e: "mention", pick: MentionPick): void
}>()
defineSlots<{
  /** One suggestion's row in the `mentions` list. */
  mention?: (props: { item: MentionSuggestion; source: MentionSource; active: boolean }) => unknown
}>()
const files = defineModel<File[]>("files", { default: () => [] })

const outerFieldOf = useField()
const { wrapped: hasField, kept: keepsField } = useWrapped(() => props, outerFieldOf)
// `inline`: the files in the text itself, drawn by an editor field (TextareaInline).
const inline = computed(() => !!props.attachments && props.attachmentsPlace === "inline")

// class/style lay out the field when there is one, and style the <textarea>
// when it stands alone; every other attr (name, maxlength, autofocus, @blur…)
// belongs to the <textarea> itself.
const attrs = useAttrs()
const givenClass = useGivenClass()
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
const history = useTextHistory(box, { value: () => props.modelValue ?? "", enabled: () => !field.value.disabled && attrs.readonly === undefined })
// A draft kept across a reload, with `draftKey`.
// Inline, the files' "[name]" are left out of it: a file cannot be kept.
useFieldDraft({ key: () => props.draftKey, value: () => (inline.value ? inlineTextWithoutFiles(props.modelValue ?? "", files.value) : props.modelValue), restore: (text) => emit("update:modelValue", text) })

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
const limits = useLabels<FileRefusalsLabels>("fileRefusals", FILE_REFUSALS_LABELS, () => props.refusalLabels)
// A refused file is shown and said in the frame (FileRefusals, as LpDropzone's), not dropped in silence.
const refusals = ref<InstanceType<typeof FileRefusals> | null>(null)
const attach = useAttachments(files, {
  accept: () => props.accept,
  maxBytes: () => props.maxBytes,
  maxFiles: () => props.maxFiles,
  // Inline, the editor field takes the files itself.
  enabled: () => !!props.attachments && !inline.value && !field.value.disabled && attrs.readonly === undefined,
  onRejected: (refused) => {
    refusals.value?.show(refused)
    emit("rejected", refused)
  },
  onOverLimit: (n, limit) => refusals.value?.overLimit(n, limit),
})
const { dragging, full } = attach
// The right-click menu acts on the textarea itself, so the history and v-model see its edits as typing.
const menuHost = useFieldMenuHost(box, {
  enabled: () => props.menu,
  history,
  defaultValue: () => props.defaultValue,
  own: (menu) =>
    props.attachments
      ? [{ label: menu.labels.value.attachFile, icon: "lucide:paperclip", disabled: field.value.disabled || full.value, onSelect: () => attach.pick(box.value) }]
      : [],
  extra: () => props.menuItems,
})
// The paperclip stays a stop (aria-disabled, not disabled) once full, so its tip can say why.
const attachTip = computed(() => (full.value ? limits.value.full.replace("{limit}", String(attach.limit.value)) : labels.value.attach))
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
      "lp-entry rounded-control border bg-surface-soft px-3 py-2 text-sm text-ink outline-none lp-state placeholder:text-muted focus:border-brand focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-55",
      field.value.invalid ? "border-danger focus:border-danger focus:ring-danger-soft" : "border-line",
    ),
    // Under the box; with attachments, a line of its own at the frame's bottom,
    // as tall as the paperclip and ending just before it, so the two sit side by side.
    counter: props.attachments && !inline.value ? "mb-1 flex h-7 items-center justify-end ps-3 pe-9" : "mt-1 flex justify-end",
    // With attachments: the frame around the text (and, `inside`, the chips), wearing the box's border, fill and focus ring.
    frame: mergeClass(
      "relative flex flex-col rounded-control border bg-surface-soft transition-[border-color,background-color,box-shadow] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none focus-within:border-brand focus-within:ring-2 focus-within:ring-ring",
      field.value.invalid ? "border-danger focus-within:border-danger focus-within:ring-danger-soft" : "border-line",
    ),
    ...FILE_CHIPS_UI,
    attach: "absolute bottom-1 end-1 size-7 text-muted hover:text-ink",
    drop: "pointer-events-none absolute inset-0 grid place-items-center rounded-control border-2 border-dashed border-brand bg-brand/10 text-sm font-medium text-brand backdrop-blur-[1px]",
    ...FILE_REFUSALS_UI,
    // On the frame's bottom edge, clear of the paperclip.
    refusals: mergeClass(FILE_REFUSALS_UI.refusals, "inset-x-2 bottom-1.5 pe-9"),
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
    : mergeClass(ui.value.control, hasField.value ? "" : givenClass()),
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

// EditorField's props with `attachmentsPlace="inline"`: the textarea's, read the way the field takes them.
const inlineField = computed(() => ({
  placeholder: props.placeholder,
  rows: props.rows ?? 4,
  maxRows: props.autosize ? Math.max(props.maxRows, props.rows ?? 4) : (props.rows ?? 4),
  editable: !field.value.disabled && attrs.readonly === undefined,
  invalid: field.value.invalid,
  accept: props.accept,
  maxBytes: props.maxBytes,
  maxFiles: props.maxFiles,
  attachLabel: labels.value.attach,
  removeLabel: labels.value.remove,
  refusalLabels: props.refusalLabels,
  menu: props.menu,
  menuItems: props.menuItems,
  ui: { frame: ui.value.frame, control: props.ui?.control, attach: ui.value.attach, refusals: ui.value.refusals, refused: ui.value.refused },
  class: hasField.value ? undefined : givenClass(),
  style: hasField.value ? undefined : (attrs.style as never),
  attributes: {
    id: field.value.id,
    // A <label for> does not name an editable <div>: the label's id does (LpFormField writes it as `${id}-label`).
    "aria-labelledby": field.value.labelId ?? (hasField.value && props.label ? `${field.value.id}-label` : undefined),
    "aria-describedby": boxBinds.value["aria-describedby"],
    "aria-invalid": field.value.invalid ? "true" : undefined,
    "aria-required": field.value.required ? "true" : undefined,
    "aria-readonly": field.value.disabled ? "true" : undefined,
    "aria-label": typeof attrs["aria-label"] === "string" ? attrs["aria-label"] : undefined,
    "data-lp-textarea": "",
  },
}))

usePaletteControl({ label: () => props.label, disabled: () => field.value.disabled, invalid: () => field.value.invalid, editorProps: () => ({ label: undefined, hint: undefined, error: undefined }) })
</script>

<template>
  <FieldWrapper
    v-bind="fieldWrapperBinds(hasField, field, $props, attrs, keepsField)"
  >
    <textarea
      v-if="!attachments"
      ref="box"
      v-bind="boxBinds"
      @input="$emit('update:modelValue', ($event.target as HTMLTextAreaElement).value); fit()"
      @contextmenu="menuHost.onContextMenu"
    />
    <TextareaInline
      v-else-if="inline"
      v-model:files="files"
      :model-value="modelValue"
      :field="inlineField"
      :box="boxBinds"
      :control="mergeClass(ui.control, hasField ? '' : givenClass())"
      data-lp-textarea-inline
      @update:model-value="(text: string) => $emit('update:modelValue', text)"
      @rejected="(reason: FileRejection[]) => $emit('rejected', reason)"
    />
    <!-- Out of scroll anchoring: switching attachmentsPlace grows the frame's
         top row while the row under it shrinks, and a browser anchoring the
         scroll to the text would scroll the page by the growth on every frame
         of the fold, so the field jumped one way and not the other. -->
    <div
      v-else
      class="flex w-full flex-col [overflow-anchor:none]"
      :class="hasField ? undefined : givenClass()"
      :style="hasField ? undefined : (attrs.style as never)"
      data-lp-textarea-attachments
    >
      <!-- The menu on the whole frame: its chips, paperclip and padding too. -->
      <div
        :class="ui.frame"
        data-part="frame"
        data-lp-ring-owner
        @contextmenu="menuHost.onContextMenu"
        @dragenter="attach.onDragOver"
        @dragover="attach.onDragOver"
        @dragleave="attach.onDragLeave"
        @drop="attach.onDrop"
      >
        <!-- Both rows stay mounted: switching attachmentsPlace folds one shut
             as the other opens, on the same tokens and with the same padding,
             so the chips leave one place and arrive in the other while the
             field's total height holds (only the text slides). -->
        <FileChips
          :shown="inside"
          :files="files"
          :ui="ui"
          :preview="attach.preview"
          :remove-label="labels.remove"
          :limit="attach.limit.value"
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
        <!-- With attachments the counter is in the frame, on the paperclip's line. -->
        <LpCollapse :open="counter" class="flow-root">
          <div :class="ui.counter" data-part="counter">
            <CharCounter :id="counterId" :value="modelValue" :max="maxLength" />
          </div>
        </LpCollapse>
        <LpTooltip :content="attachTip" label>
          <LpButton
            variant="ghost" size="xs" square
            :class="ui.attach"
            data-part="attach"
            :aria-label="attachTip"
            :disabled="field.disabled"
            :aria-disabled="full && !field.disabled ? 'true' : undefined"
            :data-full="full ? '' : undefined"
            data-lp-textarea-attach
            @click="attach.pick(box)"
          >
            <LpIcon name="lucide:paperclip" :size="16" />
          </LpButton>
        </LpTooltip>
        <FileRefusals ref="refusals" :ui="ui" :labels="refusalLabels" :max-bytes="maxBytes" :max-files="attach.limit.value" />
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
        :limit="attach.limit.value"
        class="pt-2"
        data-lp-textarea-files
        :data-place="inside ? undefined : 'below'"
        @remove="removeFile"
        @replace="attach.replace"
      />
    </div>
    <!-- Folds away and back when `counter` is switched; flow-root keeps the
         counter's top margin inside the fold, so nothing jumps when it ends. -->
    <LpCollapse v-if="!attachments || inline" :open="counter" class="flow-root">
      <div :class="ui.counter" data-part="counter">
        <CharCounter :id="counterId" :value="modelValue" :max="maxLength" />
      </div>
    </LpCollapse>
    <FieldMentions v-if="mentions?.length && !inline" :field="box" :sources="mentions" :labels="mentionLabels" @mention="emit('mention', $event)">
      <template v-if="$slots.mention" #mention="slotProps"><slot name="mention" v-bind="slotProps" /></template>
    </FieldMentions>
    <FieldMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </FieldWrapper>
</template>
