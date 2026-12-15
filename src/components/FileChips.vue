<script lang="ts">
export { FILE_CHIPS_UI } from "./FileChip.vue"
export type { ChipFile, FileChipPart, FileChipsLabels, SentFile } from "./FileChip.vue"
</script>

<script setup lang="ts" generic="F extends ChipFile = File">
/*
 * The row of files attached to something being written: one FileChip per
 * file (open, edit, copy, download, remove; see there). Internal; the host
 * owns the files (useAttachments) and the resolved part classes, so its `ui`
 * reaches the chips, and the lightbox pages through all the row's pictures.
 *
 * Motion: a chip scales and fades in and out on the tokens while its
 * neighbours glide into place, and the row folds open with its first chip and
 * shut with its last (LpCollapse), so whatever sits under it eases instead of
 * jumping. `shown` folds it away with its chips still attached: a host that
 * moves the row elsewhere (LpTextarea's `attachmentsPlace`) folds one shut as
 * the other opens. The host's class (its padding) goes on the list inside the
 * fold, so the padding folds with it.
 */
import { computed } from "vue"
import FileChip, { type FileChipPart, type FileChipsLabels } from "./FileChip.vue"
import { chipFileKey, type ChipFile } from "./chipFile"
import LpCollapse from "./LpCollapse.vue"
import { chipLeave } from "./chipLeave"

// Several roots underneath (the fold, its list): the host's class and markers go on the list.
defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    files: F[]
    ui: Record<FileChipPart, string>
    /** An image's preview URL, or nothing for a file shown by its icon. */
    preview: (file: F) => string | undefined
    /** The remove button's label, "{name}" standing for the file's name. */
    removeLabel: string
    labels?: Partial<FileChipsLabels>
    /** The host's `maxFiles`: chips from this index on are marked over the limit. */
    limit?: number
    /** The row is in place; off, it folds away though files stay attached. */
    shown?: boolean
    /** No remove or edit: files already sent (LpFileChips). */
    readonly?: boolean
  }>(),
  { labels: undefined, limit: Infinity, shown: true, readonly: false },
)
const emit = defineEmits<{ (e: "remove", file: F): void; (e: "replace", file: F, next: File): void }>()


const open = computed(() => props.shown && props.files.length > 0)

/*
 * Chips glide to their new places only while the row is shown. TransitionGroup
 * reads where each chip stood on the page before a render and after it, so
 * when the row itself moves (the host's other row folds open above it in the
 * same render, the moment attachmentsPlace switches) every chip "moved": the
 * chips of the row folding shut were translated by the other row's height,
 * the fold read that overflow as its height (twice the row) and closed from
 * there, and the field grew by a row for a frame and jumped back. Folded
 * away, the move class is one with no transition: TransitionGroup sees none
 * and leaves the chips where they are.
 */
const MOVE = "transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
const moveClass = computed(() => (props.shown ? MOVE : "lp-no-move"))
</script>

<template>
  <LpCollapse :open="open">
    <TransitionGroup
      v-bind="$attrs"
      tag="ul"
      :class="ui.files"
      data-part="files"
      enter-active-class="transition-[opacity,scale] duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
      enter-from-class="scale-90 opacity-0"
      @leave="chipLeave"
      :move-class="moveClass"
    >
      <FileChip
        v-for="(file, i) in files"
        :key="chipFileKey(file)"
        :file="file"
        :ui="ui"
        :preview="preview"
        :remove-label="removeLabel"
        :labels="labels"
        :gallery="files"
        :over="i >= limit"
        :readonly="readonly"
        @remove="emit('remove', $event)"
        @replace="(a: F, b: File) => emit('replace', a, b)"
      />
    </TransitionGroup>
  </LpCollapse>
</template>
