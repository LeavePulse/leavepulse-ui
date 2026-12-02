<script lang="ts">
/** The parts of a row of attached files, which a host names among its own. */
export type FileChipPart = "files" | "file" | "thumb" | "fileIcon" | "fileName" | "fileSize" | "remove"

/* The chips' own classes, shared by every host so they look the same wherever
   files are attached; a host adds to them (its padding) in its useUi. */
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
}

export const FILE_CHIPS_UI: Record<FileChipPart, string> = {
  files: "flex flex-wrap gap-1.5 transition-[padding] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)]",
  file: "group/file relative flex max-w-56 items-center gap-2 rounded-control border border-line bg-surface-raised py-1 pe-7 ps-1 text-xs outline-none transition-colors duration-[var(--duration-fast)] hover:border-line-strong focus-visible:ring-2 focus-visible:ring-ring data-[openable]:cursor-zoom-in",
  thumb: "size-8 shrink-0 rounded-inner object-cover",
  fileIcon: "grid size-8 shrink-0 place-items-center rounded-inner bg-ink/[0.06] text-muted",
  fileName: "truncate font-medium text-ink",
  fileSize: "text-muted",
  remove: "absolute end-1 top-1/2 -translate-y-1/2",
}
</script>

<script setup lang="ts">
/*
 * The row of files attached to something being written: a thumbnail for an
 * image or a file icon, the name, the size and a remove button. Internal; the
 * host owns the files (useAttachments) and the resolved part classes, so its
 * `ui` reaches the chips.
 *
 * - A chip is a Tab stop. Click it, Enter or Space opens a picture large in
 *   LpLightbox, paging through the attached pictures; Delete or Backspace
 *   removes it.
 * - Right-click (or Shift+F10) lists open, edit, copy, download and remove.
 *   Edit opens the picture in LpImageEditor; saving puts the edited copy in
 *   the original's place (the `replace` event), an untouched one changes nothing.
 */
import { computed, ref } from "vue"
import { useLabels } from "../composables/useLpConfig"
import IconCloseButton from "./IconCloseButton.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpButton from "./LpButton.vue"
import LpImageEditor from "./LpImageEditor.vue"
import LpLightbox from "./LpLightbox.vue"
import LpModal from "./LpModal.vue"
import { useClipboard } from "../composables/useClipboard"
import { downloadFile } from "./exportData"
import { formatBytes } from "./format"

// Several roots (the list, the lightbox, the editor): the host's class and markers go on the list.
defineOptions({ inheritAttrs: false })

const props = defineProps<{
  files: File[]
  ui: Record<FileChipPart, string>
  /** An image's preview URL, or nothing for a file shown by its icon. */
  preview: (file: File) => string | undefined
  /** The remove button's label, "{name}" standing for the file's name. */
  removeLabel: string
  labels?: Partial<FileChipsLabels>
}>()
const emit = defineEmits<{ (e: "remove", file: File): void; (e: "replace", file: File, next: File): void }>()

const text = useLabels<FileChipsLabels>(
  "fileChips",
  { open: "Open", download: "Download", edit: "Edit", copy: "Copy image", save: "Save", cancel: "Cancel" },
  () => props.labels,
)

/* The pictures among the files, for the lightbox to page through. */
const pictures = computed(() => props.files.filter((f) => !!props.preview(f)))
const items = computed(() => pictures.value.map((f) => ({ src: props.preview(f)!, title: f.name, description: formatBytes(f.size), filename: f.name })))
const viewing = ref(false)
const at = ref(0)
function open(file: File) {
  const i = pictures.value.indexOf(file)
  if (i < 0) return
  at.value = i
  viewing.value = true
}
function save(file: File) {
  downloadFile(file.name, file, file.type || "application/octet-stream")
}

/* Edit: the picture in the image editor; the edited copy replaces it. */
const editing = ref<File | null>(null)
const editor = ref<InstanceType<typeof LpImageEditor> | null>(null)
async function finishEdit() {
  const file = editing.value
  const blob = file ? await editor.value?.export() : null
  if (file && blob) emit("replace", file, new File([blob], file.name, { type: blob.type || file.type, lastModified: Date.now() }))
  editing.value = null
}

const { copy } = useClipboard()
function onKey(event: KeyboardEvent, file: File) {
  if (event.target !== event.currentTarget) return
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault()
    open(file)
  } else if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault()
    emit("remove", file)
  }
}
const menuOf = (file: File): ContextMenuItemDef[] => [
  ...(props.preview(file)
    ? [
        { label: text.value.open, icon: "lucide:maximize-2", onSelect: () => open(file) },
        { label: text.value.edit, icon: "lucide:crop", onSelect: () => (editing.value = file) },
        { label: text.value.copy, icon: "lucide:copy", onSelect: () => void copy(file) },
      ]
    : []),
  { label: text.value.download, icon: "lucide:download", onSelect: () => save(file) },
  { label: props.removeLabel.replace("{name}", file.name), icon: "lucide:x", danger: true, separatorBefore: true, onSelect: () => emit("remove", file) },
]
</script>

<template>
  <TransitionGroup
    v-bind="$attrs"
    tag="ul"
    :class="ui.files"
    data-part="files"
    enter-active-class="transition-[opacity,scale] duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
    enter-from-class="scale-90 opacity-0"
    leave-active-class="transition-[opacity,scale] duration-[var(--duration-fast)] motion-reduce:transition-none"
    leave-to-class="scale-90 opacity-0"
    move-class="transition-transform duration-[var(--duration-medium)]"
  >
    <LpContextMenu v-for="file in files" :key="`${file.name}:${file.size}:${file.lastModified}`" :items="menuOf(file)" :title="file.name">
    <li
      :class="ui.file"
      data-part="file"
      tabindex="0"
      :aria-label="`${file.name}, ${formatBytes(file.size)}`"
      :data-openable="preview(file) ? '' : undefined"
      @click="open(file)"
      @keydown="onKey($event, file)"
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
        :label="removeLabel.replace('{name}', file.name)"
        @click.stop="emit('remove', file)"
      />
    </li>
    </LpContextMenu>
  </TransitionGroup>
  <LpLightbox v-if="items.length" v-model:open="viewing" v-model:index="at" :items="items" />
  <LpModal :open="!!editing" :title="editing?.name" size="lg" @update:open="(o: boolean) => !o && (editing = null)">
    <LpImageEditor v-if="editing" ref="editor" :file="editing" />
    <template #footer>
      <LpButton variant="ghost" @click="editing = null">{{ text.cancel }}</LpButton>
      <LpButton @click="finishEdit">{{ text.save }}</LpButton>
    </template>
  </LpModal>
</template>
