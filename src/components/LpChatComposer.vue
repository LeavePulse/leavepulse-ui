<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpChatComposer. */
export type ChatComposerLabels = {
  placeholder: string
  send: string
  stop: string
  attach: string
  /** A file chip's remove button: "Remove {name}". */
  remove: string
  /** Shown over the box while files are dragged onto it. */
  drop: string
  /** The field's name for a screen reader. */
  field: string
  /** Said once when the text passes `maxLength`: `{n}` characters over. */
  tooLong: string
}

/** The chat composer's parts, for its `ui` prop, `lpConfig({ ui: { chatComposer } })` and `[data-part]` CSS. */
export type ChatComposerPart =
  | "root"
  | "box"
  | "files"
  | "file"
  | "thumb"
  | "fileIcon"
  | "fileName"
  | "fileSize"
  | "remove"
  | "field"
  | "toolbar"
  | "attach"
  | "counter"
  | "send"
  | "drop"
  | "refusals"
  | "refused"

/** What a send hands the app. */
export interface ChatMessageDraft {
  text: string
  files: File[]
}
</script>

<script setup lang="ts">
/*
 * Where a message to an assistant (or a person) is written: a box that grows
 * with the text, files attached by the clip, a paste or a drop, and a send
 * button that turns into stop while the answer is coming.
 *
 *   <LpChatComposer v-model="draft" :busy="streaming" @send="ask" @stop="abort" />
 *
 * - Enter sends and Shift+Enter breaks the line (`submit="mod-enter"` swaps
 *   them: Ctrl/⌘+Enter sends). A key pressed while an input method is
 *   composing never sends.
 * - `send({ text, files })` fires with the trimmed text and the files, then
 *   the box empties itself; nothing sends while it is empty, `busy` or
 *   `disabled`.
 * - Files: the clip opens the picker (`accept`, `maxFiles`), a pasted image
 *   or file attaches itself, and files dragged over the box show where they
 *   will land. Each is a chip with a thumbnail for an image, its size and a
 *   remove button. `v-model:files` binds them. Every route goes through the
 *   same check as LpDropzone (useFileDrop): a file outside `accept` or over
 *   `maxBytes` is not attached and arrives as `rejected` instead.
 * - `maxLength` counts down near the end and stops sending past it.
 * - `#toolbar` sits by the clip (a model picker, a mode switch); `#footer`
 *   goes under the box (a disclaimer).
 */
import FileChips from "./FileChips.vue"
import FileRefusals, { FILE_REFUSALS_LABELS, FILE_REFUSALS_UI, type FileRefusalsLabels } from "./FileRefusals.vue"
import { FILE_CHIPS_UI } from "./FileChips.vue"
import LpButton from "./LpButton.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import { computed, nextTick, ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useAttachments } from "../composables/useAttachments"
import { matchesCombo } from "../composables/useHotkeys"
import type { FileRejection } from "../composables/useFileDrop"
import { useSound } from "../sound/useSound"
import LpIcon from "./LpIcon.vue"
import LpTextarea from "./LpTextarea.vue"
import LpTooltip from "./LpTooltip.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus, useMenuItems } from "./menuItems"

const props = withDefaults(
  defineProps<{
    placeholder?: string
    /** An answer is on its way: send turns into stop. */
    busy?: boolean
    disabled?: boolean
    /** Which key sends: Enter (Shift+Enter breaks the line) or Ctrl/⌘+Enter. */
    submit?: "enter" | "mod-enter"
    /** Allow attaching files. */
    attachments?: boolean
    /** Same syntax as the input's: "image/*", ".pdf,.txt". Checked on a drop and a paste too. */
    accept?: string
    /** Largest file attached, in bytes; bigger ones are `rejected`. */
    maxBytes?: number
    /**
     * How many files may be attached. One past it is refused (shown and said
     * in the box, `rejected` with cause "count") and the clip's tip says the
     * limit. Live: lowered under the files attached, none is dropped; the
     * last ones are marked over the limit, it is said, and send waits until
     * enough are removed.
     */
    maxFiles?: number
    maxLength?: number
    /** Rows the box grows to before it scrolls. */
    maxRows?: number
    labels?: Partial<ChatComposerLabels>
    /** Wording of refused files and of the limit (the kit's `fileRefusals` labels, here for this composer). */
    refusalLabels?: Partial<FileRefusalsLabels>
    /**
     * Class overrides per part: root, box (the framed field), files (the row
     * of attached files), file (one file chip), thumb (an image's preview),
     * fileIcon (the icon of a file that is not an image), fileName, fileSize,
     * remove (a chip's remove button), field (the LpTextarea, whose own
     * `data-part="control"` it keeps), toolbar (the row
     * under it), attach (the paperclip), counter (characters left), send (the
     * send or stop button), drop (the overlay while files are dragged over),
     * refusals (the row of refused files on the box's bottom edge), refused
     * (one refused file's chip).
     */
    ui?: UiOverrides<ChatComposerPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): on the text, its
     * editing items; anywhere in the box, Attach file… (with `attachments`),
     * Copy draft and Clear all (the text and the files). False leaves the
     * browser's own menu.
     */
    menu?: boolean
    /** The app's own items, below the composer's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { submit: "enter", attachments: true, maxFiles: 10, maxRows: 10, menu: true },
)

const text = defineModel<string>({ default: "" })
const files = defineModel<File[]>("files", { default: () => [] })
const emit = defineEmits<{
  (e: "send", draft: ChatMessageDraft): void
  (e: "stop"): void
  /** Files refused by `accept`, `maxBytes` or `maxFiles`, and why (as LpDropzone's). */
  (e: "rejected", reason: FileRejection[]): void
}>()

const labels = useLabels<ChatComposerLabels>(
  "chatComposer",
  {
    placeholder: "Message…",
    send: "Send",
    stop: "Stop",
    attach: "Attach files",
    remove: "Remove {name}",
    drop: "Drop files to attach",
    field: "Message",
    tooLong: "{n} characters too long",
  },
  () => props.labels,
)

const over = computed(() => !!props.maxLength && text.value.length > props.maxLength)
const left = computed(() => (props.maxLength ? props.maxLength - text.value.length : Infinity))
/* Said once as the text goes over the limit (not on every key near the end):
   the count is shown, not read, and the note keeps the number it crossed with. */
const overNote = ref("")
watch(over, (now) => (overNote.value = now ? labels.value.tooLong.replace("{n}", String(-left.value)) : ""))
const canSend = computed(
  () =>
    !props.disabled &&
    !props.busy &&
    !over.value &&
    // Files past a lowered maxFiles hold the send: they are not sent behind the writer's back, nor dropped.
    !attach.over.value.length &&
    (text.value.trim().length > 0 || files.value.length > 0),
)

const sound = useSound()
const area = ref<InstanceType<typeof LpTextarea> | null>(null)
function focus() {
  area.value?.el?.focus()
}

function send() {
  if (!canSend.value) return
  sound.play("send")
  emit("send", { text: text.value.trim(), files: [...files.value] })
  text.value = ""
  files.value = []
  void nextTick(focus)
}

function onKeydown(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return
  if (!matchesCombo(event, props.submit === "enter" ? "Enter" : "Ctrl+Enter")) return
  event.preventDefault()
  send()
}

/* Attachments: the clip, a paste and a drop (useAttachments). */
const picker = ref<HTMLInputElement | null>(null)
const attach = useAttachments(files, {
  accept: () => props.accept,
  maxBytes: () => props.maxBytes,
  maxFiles: () => props.maxFiles,
  enabled: () => props.attachments && !props.disabled,
  onRejected: (refused) => {
    refusals.value?.show(refused)
    emit("rejected", refused)
  },
  onOverLimit: (n, limit) => refusals.value?.overLimit(n, limit),
})
const { dragging, full } = attach
// A refused file is shown and said in the box (FileRefusals, as LpDropzone's), not dropped in silence.
const refusals = ref<InstanceType<typeof FileRefusals> | null>(null)
const limits = useLabels<FileRefusalsLabels>("fileRefusals", FILE_REFUSALS_LABELS, () => props.refusalLabels)
// The clip stays a stop (aria-disabled, not disabled) once full, so its tip can say why.
const attachTip = computed(() => (full.value ? limits.value.full.replace("{limit}", String(attach.limit.value)) : labels.value.attach))
function remove(file: File) {
  attach.remove(file)
  void nextTick(focus)
}

// The composer's own items: on the box, and below the text's editing items on the text.
const shared = useMenuItems()
const draftMenu = computed<ContextMenuItemDef[]>(() => {
  if (!props.menu) return []
  const l = shared.labels.value
  const empty = !text.value && !files.value.length
  return joinMenus(
    [
      ...(props.attachments ? [{ label: l.attachFile, icon: "lucide:paperclip", disabled: props.disabled || full.value, onSelect: () => picker.value?.click() }] : []),
      shared.copyItem(text.value, l.copyDraft),
      shared.clearItem(
        () => {
          text.value = ""
          files.value = []
          void nextTick(focus)
        },
        props.disabled || empty,
        l.clearAll,
      ),
    ],
    props.menuItems,
  )
})

defineExpose({ focus, send })

const ui = useUi<ChatComposerPart>(
  "chatComposer",
  () => ({
    root: "flex w-full flex-col gap-1.5",
    box: "relative flex flex-col rounded-card border bg-surface-soft transition-[border-color,box-shadow,opacity] duration-[var(--duration-fast)] focus-within:border-brand focus-within:ring-2 focus-within:ring-ring",
    ...FILE_CHIPS_UI,
    files: `${FILE_CHIPS_UI.files} px-2.5`,
    field: "!rounded-none !border-0 !bg-transparent px-3.5 pb-1 pt-3 !shadow-none !ring-0",
    toolbar: "flex items-center gap-1 px-2 pb-2",
    attach: "rounded-full text-muted hover:text-ink",
    counter: "ms-auto text-xs tabular-nums",
    send: "relative grid size-8 place-items-center overflow-hidden rounded-full outline-none lp-press focus-visible:ring-2 focus-visible:ring-ring active:scale-90 motion-reduce:active:scale-100",
    drop: "pointer-events-none absolute inset-0 grid place-items-center rounded-card border-2 border-dashed border-brand bg-brand/10 text-sm font-medium text-brand backdrop-blur-[1px]",
    ...FILE_REFUSALS_UI,
    // Over the toolbar's middle, clear of the clip and the send button.
    refusals: mergeClass(FILE_REFUSALS_UI.refusals, "inset-x-12 bottom-3"),
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-chat-composer data-part="root">
    <LpContextMenu :items="draftMenu" :touch="false" no-hint>
    <div
      data-part="box"
      data-lp-ring-owner
      :class="[ui.box, over ? 'border-danger' : 'border-line', disabled ? 'opacity-60' : '']"
      @dragenter="attach.onDragOver"
      @dragover="attach.onDragOver"
      @dragleave="attach.onDragLeave"
      @drop="attach.onDrop"
    >
      <FileChips
        :files="files"
        :ui="ui"
        :preview="attach.preview"
        :remove-label="labels.remove"
        :limit="attach.limit.value"
        class="pt-2.5"
        data-lp-chat-files
        @remove="remove"
        @replace="attach.replace"
      />

      <LpTextarea
        ref="area"
        v-model="text"
        autosize
        :rows="1"
        :max-rows="maxRows"
        :disabled="disabled"
        :placeholder="placeholder ?? labels.placeholder"
        :aria-label="labels.field"
        :class="ui.field"
        :menu="menu"
        :menu-items="draftMenu"
        @keydown="onKeydown"
        @paste="attach.onPaste"
      />

      <div :class="ui.toolbar" data-part="toolbar">
        <template v-if="attachments">
          <input ref="picker" type="file" class="hidden" multiple :accept="accept" tabindex="-1" aria-hidden="true" @change="attach.onPick" />
          <LpTooltip :content="attachTip" label>
            <LpButton
              variant="ghost" size="xs" square
              :class="ui.attach"
              data-part="attach"
              :aria-label="attachTip"
              :disabled="disabled"
              :aria-disabled="full && !disabled ? 'true' : undefined"
              :data-full="full ? '' : undefined"
              data-lp-chat-attach
              @click="!full && picker?.click()"
            >
              <LpIcon name="lucide:paperclip" :size="16" />
            </LpButton>
          </LpTooltip>
        </template>
        <slot name="toolbar" />

        <span
          v-if="maxLength && left <= Math.max(20, maxLength * 0.1)"
          :class="[ui.counter, over ? 'text-danger' : 'text-muted']"
          data-part="counter"
          aria-hidden="true"
        >{{ left }}</span>
        <LpLiveRegion :text="overNote" />

        <LpTooltip :content="busy ? labels.stop : labels.send" label>
          <button
            type="button"
            data-part="send"
            :class="[
              ui.send,
              maxLength && left <= Math.max(20, maxLength * 0.1) ? '' : 'ms-auto',
              busy ? 'bg-ink text-surface hover:bg-ink/85' : canSend ? 'bg-brand text-ink-inverse hover:bg-brand/90' : 'bg-ink/[0.08] text-muted',
            ]"
            :aria-disabled="!busy && !canSend ? 'true' : undefined"
            :data-lp-chat-send="busy ? 'stop' : 'send'"
            @click="busy ? emit('stop') : send()"
          >
            <Transition
              mode="out-in"
              enter-active-class="transition-[opacity,scale,rotate] duration-[var(--duration-fast)] ease-[var(--ease-settle)] motion-reduce:transition-none"
              enter-from-class="scale-50 opacity-0 rotate-45"
              leave-active-class="transition-[opacity,scale] duration-[var(--duration-fast)] motion-reduce:transition-none"
              leave-to-class="scale-50 opacity-0"
            >
              <span v-if="busy" key="stop" class="size-2.5 rounded-[2px] bg-current" aria-hidden="true" />
              <LpIcon v-else key="send" name="lucide:arrow-up" :size="16" />
            </Transition>
          </button>
        </LpTooltip>
      </div>

      <Transition
        enter-active-class="transition-opacity duration-[var(--duration-fast)]"
        enter-from-class="opacity-0"
        leave-active-class="transition-opacity duration-[var(--duration-fast)]"
        leave-to-class="opacity-0"
      >
        <div
          v-if="dragging"
          data-lp-chat-drop
          data-part="drop"
          :class="ui.drop"
        >
          <span class="flex items-center gap-2"><LpIcon name="lucide:upload" :size="16" /> {{ labels.drop }}</span>
        </div>
      </Transition>
      <FileRefusals ref="refusals" :ui="ui" :labels="refusalLabels" :max-bytes="maxBytes" :max-files="attach.limit.value" />
    </div>
    </LpContextMenu>
    <slot name="footer" />
  </div>
</template>
