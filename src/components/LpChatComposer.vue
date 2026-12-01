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
import IconCloseButton from "./IconCloseButton.vue"
import LpButton from "./LpButton.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { pastedFiles, useFileDrop, type FileRejection } from "../composables/useFileDrop"
import { useSound } from "../sound/useSound"
import { formatBytes } from "./format"
import LpIcon from "./LpIcon.vue"
import LpTextarea from "./LpTextarea.vue"
import LpTooltip from "./LpTooltip.vue"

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
    maxFiles?: number
    maxLength?: number
    /** Rows the box grows to before it scrolls. */
    maxRows?: number
    labels?: Partial<ChatComposerLabels>
    /**
     * Class overrides per part: root, box (the framed field), files (the row
     * of attached files), file (one file chip), thumb (an image's preview),
     * fileIcon (the icon of a file that is not an image), fileName, fileSize,
     * remove (a chip's remove button), field (the LpTextarea, whose own
     * `data-part="control"` it keeps), toolbar (the row
     * under it), attach (the paperclip), counter (characters left), send (the
     * send or stop button), drop (the overlay while files are dragged over).
     */
    ui?: UiOverrides<ChatComposerPart>
  }>(),
  { submit: "enter", attachments: true, maxFiles: 10, maxRows: 10 },
)

const text = defineModel<string>({ default: "" })
const files = defineModel<File[]>("files", { default: () => [] })
const emit = defineEmits<{
  (e: "send", draft: ChatMessageDraft): void
  (e: "stop"): void
  /** Files refused by `accept` or `maxBytes`, and why (as LpDropzone's). */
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
  () => !props.disabled && !props.busy && !over.value && (text.value.trim().length > 0 || files.value.length > 0),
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
  if (event.key !== "Enter" || event.isComposing || event.keyCode === 229) return
  const mod = event.ctrlKey || event.metaKey
  const sends = props.submit === "enter" ? !event.shiftKey && !mod : mod
  if (!sends) return
  event.preventDefault()
  send()
}

/* Attachments. */
const picker = ref<HTMLInputElement | null>(null)
function add(list: Iterable<File>) {
  if (!props.attachments || props.disabled) return
  const room = props.maxFiles - files.value.length
  const fresh = [...list].filter((f) => !files.value.some((g) => g.name === f.name && g.size === f.size && g.lastModified === f.lastModified))
  if (room > 0 && fresh.length) files.value = [...files.value, ...fresh.slice(0, room)]
}
function remove(file: File) {
  files.value = files.value.filter((f) => f !== file)
  void nextTick(focus)
}
const fileDrop = useFileDrop({
  accept: () => props.accept,
  maxBytes: () => props.maxBytes,
  disabled: () => !props.attachments || props.disabled,
  // Text dragged over is the field's to take, not an attachment.
  filesOnly: true,
  onFiles: add,
  onRejected: (refused) => emit("rejected", refused),
})
const dragging = fileDrop.over
function onPick(event: Event) {
  const input = event.target as HTMLInputElement
  fileDrop.take(input.files)
  input.value = ""
}
function onPaste(event: ClipboardEvent) {
  const pasted = pastedFiles(event)
  if (!pasted.length || !props.attachments) return
  fileDrop.take(pasted)
  // A cell copied from a spreadsheet comes as text and a picture of it: the
  // text still pastes; only a paste that is nothing but files is taken whole.
  if (!event.clipboardData?.getData("text/plain")) event.preventDefault()
}
function onDrop(event: DragEvent) {
  fileDrop.take(fileDrop.onDrop(event)?.files)
}

/* Thumbnails for images, released when their file goes. */
const previews = new Map<File, string>()
function preview(file: File): string | undefined {
  if (!file.type.startsWith("image/") || typeof URL === "undefined" || !URL.createObjectURL) return undefined
  let url = previews.get(file)
  if (!url) {
    url = URL.createObjectURL(file)
    previews.set(file, url)
  }
  return url
}
watch(files, (now) => {
  for (const [file, url] of previews) {
    if (!now.includes(file)) {
      URL.revokeObjectURL(url)
      previews.delete(file)
    }
  }
})
onBeforeUnmount(() => previews.forEach((url) => URL.revokeObjectURL(url)))

defineExpose({ focus, send })

const ui = useUi<ChatComposerPart>(
  "chatComposer",
  () => ({
    root: "flex w-full flex-col gap-1.5",
    box: "relative flex flex-col rounded-card border bg-surface-soft transition-[border-color,box-shadow] duration-[var(--duration-fast)] focus-within:border-brand focus-within:ring-2 focus-within:ring-ring",
    files: "flex flex-wrap gap-1.5 px-2.5 transition-[padding] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)]",
    file: "group/file relative flex max-w-56 items-center gap-2 rounded-control border border-line bg-surface-raised py-1 pe-7 ps-1 text-xs",
    thumb: "size-8 shrink-0 rounded-inner object-cover",
    fileIcon: "grid size-8 shrink-0 place-items-center rounded-inner bg-ink/[0.06] text-muted",
    fileName: "truncate font-medium text-ink",
    fileSize: "text-muted",
    remove: "absolute end-1 top-1/2 -translate-y-1/2",
    field: "!rounded-none !border-0 !bg-transparent px-3.5 pb-1 pt-3 !shadow-none !ring-0",
    toolbar: "flex items-center gap-1 px-2 pb-2",
    attach: "rounded-full text-muted hover:text-ink",
    counter: "ms-auto text-xs tabular-nums",
    send: "relative grid size-8 place-items-center overflow-hidden rounded-full outline-none lp-press focus-visible:ring-2 focus-visible:ring-ring active:scale-90 motion-reduce:active:scale-100",
    drop: "pointer-events-none absolute inset-0 grid place-items-center rounded-card border-2 border-dashed border-brand bg-brand/10 text-sm font-medium text-brand backdrop-blur-[1px]",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-chat-composer data-part="root">
    <div
      data-part="box"
      :class="[ui.box, over ? 'border-danger' : 'border-line', disabled ? 'opacity-60' : '']"
      @dragenter="fileDrop.onDragOver"
      @dragover="fileDrop.onDragOver"
      @dragleave="fileDrop.onDragLeave"
      @drop="onDrop"
    >
      <TransitionGroup
        tag="ul"
        :class="[ui.files, files.length ? 'pt-2.5' : 'pt-0']"
        data-part="files"
        enter-active-class="transition-[opacity,scale] duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
        enter-from-class="scale-90 opacity-0"
        leave-active-class="transition-[opacity,scale] duration-[var(--duration-fast)] motion-reduce:transition-none"
        leave-to-class="scale-90 opacity-0"
        move-class="transition-transform duration-[var(--duration-medium)]"
        data-lp-chat-files
      >
        <li
          v-for="file in files"
          :key="`${file.name}:${file.size}:${file.lastModified}`"
          :class="ui.file"
          data-part="file"
        >
          <img v-if="preview(file)" :src="preview(file)" alt="" :class="ui.thumb" data-part="thumb" />
          <span v-else :class="ui.fileIcon" data-part="fileIcon" aria-hidden="true">
            <LpIcon name="lucide:file" :size="14" />
          </span>
          <span class="flex min-w-0 flex-col">
            <span :class="ui.fileName" data-part="fileName">{{ file.name }}</span>
            <span :class="ui.fileSize" data-part="fileSize">{{ formatBytes(file.size) }}</span>
          </span>
          <IconCloseButton
            :class="ui.remove"
            data-part="remove"
            :label="labels.remove.replace('{name}', file.name)"
            @click="remove(file)"
          />
        </li>
      </TransitionGroup>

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
        @keydown="onKeydown"
        @paste="onPaste"
      />

      <div :class="ui.toolbar" data-part="toolbar">
        <template v-if="attachments">
          <input ref="picker" type="file" class="hidden" multiple :accept="accept" tabindex="-1" aria-hidden="true" @change="onPick" />
          <LpTooltip :content="labels.attach" label>
            <LpButton
              variant="ghost" size="xs" square
              :class="ui.attach"
              data-part="attach"
              :aria-label="labels.attach"
              :disabled="disabled || files.length >= maxFiles"
              data-lp-chat-attach
              @click="picker?.click()"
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
    </div>
    <slot name="footer" />
  </div>
</template>
