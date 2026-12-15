<script lang="ts">
export { chipFileKey, isFileObject, isPictureFile, type ChipFile, type SentFile } from "./chipFile"

/** The parts of an attached file's chip, which a host names among its own. */
export type FileChipPart = "files" | "file" | "thumb" | "fileIcon" | "fileName" | "fileSize" | "remove"

/** Wording of the attached files' own actions. */
export type FileChipsLabels = {
  /** A chip's "open" action: the picture, large. */
  open: string
  /** Saves the file back to the device. */
  download: string
  /** Opens a picture in the image editor (crop, turn, straighten). */
  edit: string
  /** Puts a picture on the clipboard. */
  copy: string
  /** The editor's buttons. */
  save: string
  cancel: string
  /** A file past the host's `maxFiles` (lowered under the files attached): shown in place of its size. */
  over: string
}

/* The chips' own classes, shared by every host so they look the same wherever
   files are attached; a host adds to them (its padding) in its useUi. */
export const FILE_CHIPS_UI: Record<FileChipPart, string> = {
  files: "flex flex-wrap gap-1.5",
  file: "group/file relative flex max-w-56 items-center gap-2 rounded-control border border-line bg-surface-raised py-1 pe-7 ps-1 text-xs outline-none transition-colors duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none hover:border-line-strong focus-visible:ring-2 focus-visible:ring-ring data-[openable]:cursor-zoom-in data-[over]:border-danger data-[over]:bg-danger-soft data-[over]:hover:border-danger",
  thumb: "size-8 shrink-0 rounded-inner object-cover",
  fileIcon: "grid size-8 shrink-0 place-items-center rounded-inner bg-ink/[0.06] text-muted",
  fileName: "truncate font-medium text-ink",
  fileSize: "text-muted transition-colors duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none group-data-[over]/file:text-danger",
  remove: "absolute end-1 top-1/2 -translate-y-1/2",
}

/* The chip in a line of text, sitting on the words' baseline like a word: a
   small thumbnail, the name, a small x; the size is left to its label. */
export const FILE_CHIP_INLINE_UI: Record<FileChipPart, string> = {
  files: "",
  file: "relative inline-flex max-w-48 items-center gap-1 rounded-md border border-line bg-surface-raised py-px pe-0.5 ps-px align-[-0.3em] text-[0.85em] leading-[1.35] outline-none transition-[border-color,background-color,box-shadow] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none hover:border-line-strong data-[openable]:cursor-zoom-in data-[over]:border-danger data-[over]:bg-danger-soft data-[over]:hover:border-danger",
  thumb: "size-[1.35em] shrink-0 rounded-[3px] object-cover",
  fileIcon: "grid size-[1.35em] shrink-0 place-items-center rounded-[3px] bg-ink/[0.06] text-muted",
  fileName: "truncate font-medium text-ink",
  fileSize: "sr-only",
  remove: "rounded-[3px] p-0 [&_svg]:size-3",
}
</script>

<script setup lang="ts" generic="F extends ChipFile = File">
/*
 * One attached file: a thumbnail for an image or a file icon, the name, the
 * size and a remove button. Internal; FileChips lists them under or inside a
 * field, and the editor's attachments plugin sets one in a line of text
 * (`inline`). The host owns the file (useAttachments) and its preview URL.
 *
 * - Click it, Enter or Space opens a picture large in LpLightbox, paging
 *   through `gallery`; Delete or Backspace removes it. In a list it is a Tab
 *   stop; inline the editor's caret selects it and its keys reach it through
 *   `open()` and `openMenu()`.
 * - Right-click (or Shift+F10) lists open, edit, copy, download and remove.
 *   Edit opens the picture in LpImageEditor; saving puts the edited copy in
 *   the original's place (the `replace` event), an untouched one changes nothing.
 *
 * The root is one plain element (an <li>, or a <span> inline) that carries
 * nothing but the chip, so a TransitionGroup around a list of them can fade
 * one out and glide its neighbours into place. The menu, the lightbox and the
 * image editor live inside it; the last two are portalled out.
 */
import { computed, ref, shallowRef } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { matchesCombo } from "../composables/useHotkeys"
import { useClipboard } from "../composables/useClipboard"
import IconCloseButton from "./IconCloseButton.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpButton from "./LpButton.vue"
import LpImageEditor from "./LpImageEditor.vue"
import LpLightbox from "./LpLightbox.vue"
import LpModal from "./LpModal.vue"
import LpSwap from "./LpSwap.vue"
import { clickLink, downloadFile } from "./exportData"
import { isFileObject, type ChipFile } from "./chipFile"
import { formatBytes } from "./format"

const props = defineProps<{
  file: F
  /** An image's preview URL, or nothing for a file shown by its icon. */
  preview: (file: F) => string | undefined
  /** The remove button's label, "{name}" standing for the file's name. */
  removeLabel: string
  /** The resolved part classes; by default the kit's, the inline ones with `inline`. */
  ui?: Partial<Record<FileChipPart, string>>
  /** Sits in a line of text: compact, on the baseline, not a Tab stop of its own. */
  inline?: boolean
  /** The files the lightbox pages through (the pictures among them); by default this one alone. */
  gallery?: F[]
  /** No remove button or action (a read-only document). */
  readonly?: boolean
  /** Past the host's `maxFiles`: marked in the danger tone, "over the limit" in place of its size. */
  over?: boolean
  labels?: Partial<FileChipsLabels>
}>()
const emit = defineEmits<{ (e: "remove", file: F): void; (e: "replace", file: F, next: File): void }>()

const text = useLabels<FileChipsLabels>(
  "fileChips",
  { open: "Open", download: "Download", edit: "Edit", copy: "Copy image", save: "Save", cancel: "Cancel", over: "Over the limit" },
  () => props.labels,
)
const cls = computed(() => ({ ...(props.inline ? FILE_CHIP_INLINE_UI : FILE_CHIPS_UI), ...props.ui }))
const url = computed(() => props.preview(props.file))
const removeText = computed(() => props.removeLabel.replace("{name}", props.file.name))

/* The pictures to page through, for the lightbox, mounted on the first open. */
const pictures = computed(() => (props.gallery ?? [props.file]).filter((f) => !!props.preview(f)))
const sizeText = (f: F) => (f.size === undefined ? "" : formatBytes(f.size))
const items = computed(() => pictures.value.map((f) => ({ src: props.preview(f)!, title: f.name, description: sizeText(f) || undefined, filename: f.name })))
/* Only a File in hand can be edited; a sent one is shown as it was sent. */
const editable = computed(() => !props.readonly && isFileObject(props.file))
const viewing = ref(false)
const seen = ref(false)
const at = ref(0)
function open() {
  const i = pictures.value.indexOf(props.file)
  if (i < 0) return
  at.value = i
  seen.value = true
  viewing.value = true
}

/* Edit: the picture in the image editor; the edited copy replaces it. */
const editing = ref(false)
const editor = ref<InstanceType<typeof LpImageEditor> | null>(null)
async function finishEdit() {
  const file = props.file
  if (!isFileObject(file)) return
  const blob = await editor.value?.export()
  if (blob) emit("replace", file, new File([blob], file.name, { type: blob.type || file.type, lastModified: Date.now() }))
  editing.value = false
}

const { copy } = useClipboard()
/* A sent file's bytes are behind its URL: copied by fetching them, downloaded by following the link. */
async function copyPicture() {
  const file = props.file
  if (isFileObject(file)) return void copy(file)
  if (!file.url) return
  try {
    const blob = await (await fetch(file.url)).blob()
    void copy(blob)
  } catch {
    /* A copy that cannot happen is a disappointment, not an exception. */
  }
}
function download() {
  const file = props.file
  if (isFileObject(file)) return downloadFile(file.name, file, file.type || "application/octet-stream")
  const doc = chip.value?.ownerDocument ?? (typeof document === "undefined" ? undefined : document)
  if (file.url && doc) clickLink(doc, { href: file.url, download: file.name, rel: "noopener" })
}
const remove = () => !props.readonly && emit("remove", props.file)
function onKey(event: KeyboardEvent) {
  if (event.target !== event.currentTarget) return
  if (matchesCombo(event, ["Enter", "Space"])) {
    event.preventDefault()
    open()
  } else if (matchesCombo(event, ["Delete", "Backspace"])) {
    event.preventDefault()
    remove()
  }
}
const menu = computed<ContextMenuItemDef[]>(() => [
  ...(url.value
    ? [
        { label: text.value.open, icon: "lucide:maximize-2", onSelect: open },
        ...(editable.value ? [{ label: text.value.edit, icon: "lucide:crop", onSelect: () => (editing.value = true) }] : []),
        { label: text.value.copy, icon: "lucide:copy", onSelect: () => void copyPicture() },
      ]
    : []),
  ...(isFileObject(props.file) || props.file.url ? [{ label: text.value.download, icon: "lucide:download", onSelect: download }] : []),
  ...(props.readonly ? [] : [{ label: removeText.value, icon: "lucide:x", danger: true, separatorBefore: true, onSelect: remove }]),
])

/* The menu from the keyboard, for a host whose caret holds the chip (the editor's Shift+F10). */
const chip = shallowRef<HTMLElement | null>(null)
function openMenu() {
  const el = chip.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const view = el.ownerDocument.defaultView ?? window
  el.dispatchEvent(new view.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: rect.left + 4, clientY: rect.bottom, button: 2 }))
}
defineExpose({ open, openMenu, el: chip })
</script>

<template>
  <component :is="inline ? 'span' : 'li'" :class="inline ? 'inline' : 'flex min-w-0'" data-lp-file-chip>
    <LpContextMenu :items="menu" :title="file.name">
      <span
        ref="chip"
        :class="cls.file"
        data-part="file"
        :tabindex="inline ? undefined : 0"
        :role="inline ? 'img' : undefined"
        :aria-label="[file.name, sizeText(file), over ? text.over : ''].filter(Boolean).join(', ')"
        :data-over="over ? '' : undefined"
        :data-openable="url ? '' : undefined"
        :data-inline="inline ? '' : undefined"
        @click="open"
        @keydown="onKey"
      >
        <img v-if="url" :src="url" alt="" :class="cls.thumb" data-part="thumb" draggable="false" />
        <span v-else :class="cls.fileIcon" data-part="fileIcon" aria-hidden="true">
          <LpIcon name="lucide:file" :size="inline ? 11 : 14" />
        </span>
        <span v-if="inline" :class="cls.fileName" data-part="fileName">{{ file.name }}</span>
        <span v-else class="flex min-w-0 flex-col">
          <span :class="cls.fileName" data-part="fileName">{{ file.name }}</span>
          <!-- Its size gives way to "over the limit" (and back) through LpSwap:
               the old words fade, the new ones rise in, and the line eases its
               width, so the chip (and the chips after it in the row) widens
               and narrows instead of jumping. Kept on one line: while the
               width catches up, "over the limit" must not wrap to two. -->
          <LpSwap :swap-key="over ? 'over' : 'size'" axis="width" :ui="{ content: 'whitespace-nowrap' }">
            <span v-if="over || file.size !== undefined" :class="cls.fileSize" data-part="fileSize">{{ over ? text.over : sizeText(file) }}</span>
          </LpSwap>
        </span>
        <span v-if="inline && file.size !== undefined" :class="cls.fileSize" data-part="fileSize">{{ sizeText(file) }}</span>
        <IconCloseButton v-if="!readonly" :class="cls.remove" data-part="remove" :label="removeText" :tabindex="inline ? -1 : undefined" @click.stop="remove" />
      </span>
    </LpContextMenu>
    <LpLightbox v-if="seen && items.length" v-model:open="viewing" v-model:index="at" :items="items" />
    <LpModal :open="editing" :title="file.name" size="lg" @update:open="(o: boolean) => !o && (editing = false)">
      <LpImageEditor v-if="editing && isFileObject(file)" ref="editor" :file="file" />
      <template #footer>
        <LpButton variant="ghost" @click="editing = false">{{ text.cancel }}</LpButton>
        <LpButton @click="finishEdit">{{ text.save }}</LpButton>
      </template>
    </LpModal>
  </component>
</template>
