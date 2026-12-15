<script lang="ts">
// Attributes and the consumer's class go to the list inside the fold.
export default { inheritAttrs: false }

export type { ChipFile, FileChipPart, FileChipsLabels, SentFile } from "./FileChip.vue"
</script>

<script setup lang="ts">
/*
 * Files that were sent, shown with the same chips the composer and the
 * textarea show while they are attached: a sent message's files, a ticket's
 * attachments, a document's uploads.
 *
 *   <LpFileChips :files="message.files" />
 *   <LpFileChips :files="[{ name: 'shot.png', type: 'image/png', size: 48213, url }]" />
 *
 * - A file is a `File` in hand or a sent one, `{ name, size?, type?, url?, key? }`.
 *   A picture shows its thumbnail (an object URL made and let go here for a
 *   File, its `url` for a sent one); anything else shows the file icon.
 * - Read-only: no remove button and no edit. Click, Enter or Space opens a
 *   picture large, paging through the row's pictures; right-click (or
 *   Shift+F10) opens, copies the picture and downloads (a sent file through
 *   its `url`).
 * - `preview(file)` gives the thumbnail URL instead, for a server that keeps a
 *   small copy apart from the original.
 * - Chips fade and scale in as files are added to the row, the row folds open
 *   with its first one (so streamed attachments ease in).
 */
import { computed, onBeforeUnmount, watch } from "vue"
import { useUi, type UiOverrides } from "../composables/useUi"
import FileChips from "./FileChips.vue"
import { FILE_CHIPS_UI, type FileChipPart, type FileChipsLabels } from "./FileChip.vue"
import { isFileObject, isPictureFile, type ChipFile } from "./chipFile"

const props = defineProps<{
  /** The files, in order. */
  files: readonly ChipFile[]
  /** The thumbnail's URL for a file; by default its own picture (none for a file that is not one). */
  preview?: (file: ChipFile) => string | undefined
  labels?: Partial<FileChipsLabels>
  /** Classes for the parts: files (the row), file (one chip), thumb, fileIcon, fileName, fileSize, remove. */
  ui?: UiOverrides<FileChipPart>
}>()

/* Object URLs for the Files among them, made on first look and let go when the file leaves the row. */
const urls = new Map<File, string>()
function ownPreview(file: ChipFile): string | undefined {
  if (!isPictureFile(file)) return undefined
  if (!isFileObject(file)) return file.url
  if (typeof URL === "undefined" || !URL.createObjectURL) return undefined
  let url = urls.get(file)
  if (!url) {
    url = URL.createObjectURL(file)
    urls.set(file, url)
  }
  return url
}
watch(
  () => props.files,
  (files) => {
    for (const [file, url] of urls) {
      if (files.includes(file)) continue
      urls.delete(file)
      URL.revokeObjectURL(url)
    }
  },
)
onBeforeUnmount(() => {
  urls.forEach((url) => URL.revokeObjectURL(url))
  urls.clear()
})

const previewOf = (file: ChipFile) => (props.preview ? props.preview(file) : ownPreview(file))
const list = computed(() => [...props.files])

const ui = useUi<FileChipPart>("fileChips", () => FILE_CHIPS_UI, () => props.ui)
</script>

<template>
  <FileChips
    v-bind="$attrs"
    :files="list"
    :ui="ui"
    :preview="previewOf"
    remove-label=""
    :labels="labels"
    readonly
    data-lp-file-chips
  />
</template>
