<script lang="ts">
/** The parts of a row of attached files, which a host names among its own. */
export type FileChipPart = "files" | "file" | "thumb" | "fileIcon" | "fileName" | "fileSize" | "remove"

/* The chips' own classes, shared by every host so they look the same wherever
   files are attached; a host adds to them (its padding) in its useUi. */
export const FILE_CHIPS_UI: Record<FileChipPart, string> = {
  files: "flex flex-wrap gap-1.5 transition-[padding] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)]",
  file: "group/file relative flex max-w-56 items-center gap-2 rounded-control border border-line bg-surface-raised py-1 pe-7 ps-1 text-xs",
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
 */
import IconCloseButton from "./IconCloseButton.vue"
import LpIcon from "./LpIcon.vue"
import { formatBytes } from "./format"

defineProps<{
  files: File[]
  ui: Record<FileChipPart, string>
  /** An image's preview URL, or nothing for a file shown by its icon. */
  preview: (file: File) => string | undefined
  /** The remove button's label, "{name}" standing for the file's name. */
  removeLabel: string
}>()
defineEmits<{ (e: "remove", file: File): void }>()
</script>

<template>
  <TransitionGroup
    tag="ul"
    :class="ui.files"
    data-part="files"
    enter-active-class="transition-[opacity,scale] duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
    enter-from-class="scale-90 opacity-0"
    leave-active-class="transition-[opacity,scale] duration-[var(--duration-fast)] motion-reduce:transition-none"
    leave-to-class="scale-90 opacity-0"
    move-class="transition-transform duration-[var(--duration-medium)]"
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
        :label="removeLabel.replace('{name}', file.name)"
        @click="$emit('remove', file)"
      />
    </li>
  </TransitionGroup>
</template>
