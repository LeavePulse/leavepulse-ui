<script setup lang="ts">
/*
 * An attached file in a line of text: FileChip in its inline look, drawn from
 * the file the editor keeps under the node's id. The editor's keys reach it as
 * events on this node's DOM (Enter opens it, Shift+F10 its menu); a chip whose
 * file is not there (pasted from another document) shows its name muted.
 */
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/vue-3"
import { computed, ref, watch } from "vue"
import FileChip from "../components/FileChip.vue"
import { storageOf } from "./attachments"

const props = defineProps<NodeViewProps>()

const id = computed(() => String(props.node.attrs.id))
const host = computed(() => storageOf(props.editor)?.host().value ?? null)
const file = computed(() => host.value?.file(id.value))
/* FileChip is generic over its file, so its instance type is spelled out: what it exposes. */
const chip = ref<{ el: HTMLElement | null; open: () => void; openMenu: () => void } | null>(null)

// The chip as drawn, for the ghost it leaves when it is deleted from the text.
watch(
  () => chip.value?.el,
  (el) => {
    const storage = storageOf(props.editor)
    if (el && storage) storage.drawn.set(id.value, el)
  },
)
</script>

<template>
  <NodeViewWrapper
    as="span"
    class="lp-attachment"
    :data-id="id"
    @lp-attachment-open="chip?.open()"
    @lp-attachment-menu="chip?.openMenu()"
  >
    <FileChip
      v-if="file && host"
      ref="chip"
      inline
      :file="file"
      :preview="host.preview"
      :remove-label="host.removeLabel()"
      :gallery="host.files()"
      :readonly="!editor.isEditable"
      :over="host.over(id)"
      @remove="host.remove(id)"
      @replace="(_: File, next: File) => host?.replace(id, next)"
    />
    <span v-else class="rounded-md bg-ink/[0.06] px-1 text-[0.85em] text-muted">{{ id.split(":")[0] }}</span>
  </NodeViewWrapper>
</template>

<style>
/* An attached file in a line of text, and the ghost a deleted one leaves (attachments.ts). */
.lp-rich-doc .lp-attachment {
  margin: 0 1px;
  white-space: nowrap;
}
.lp-rich-doc .lp-attachment-ghost {
  display: inline-block;
  pointer-events: none;
  vertical-align: -0.3em;
}
/* over utilities: the chip's own drop below the line is its ghost's here, and would be taken twice. */
.lp-rich-doc .lp-attachment-ghost > * {
  vertical-align: top;
}
.lp-rich-doc .lp-attachment.ProseMirror-selectednode [data-part="file"] {
  border-color: var(--color-brand);
  box-shadow: 0 0 0 2px var(--color-ring);
}
</style>
