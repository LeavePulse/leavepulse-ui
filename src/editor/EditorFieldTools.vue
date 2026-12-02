<script lang="ts">
import { mergeClass } from "../composables/useMergedClass"
import { FILE_REFUSALS_UI } from "../components/FileRefusals.vue"

/** The parts of a field with files in its text: the frame, its paperclip, its refused files. */
export type EditorFieldPart = "field" | "attach" | "refusals" | "refused"

/**
 * The frame of an editor field (LpRichEditor `variant="field"`, EditorField):
 * the box LpTextarea draws, whose border goes dashed while files are dragged over it.
 */
export const FIELD_FRAME =
  "lp-rich-frame relative flex min-w-0 flex-col rounded-control border bg-surface-soft text-sm text-ink transition-[border-color,background-color,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none focus-within:border-brand focus-within:ring-2 focus-within:ring-ring data-[dragging]:border-dashed data-[dragging]:border-brand data-[dragging]:bg-brand/5"

/** The default part classes of an editor field. */
export function fieldUi(invalid: boolean): Record<EditorFieldPart, string> {
  return {
    field: mergeClass(FIELD_FRAME, invalid ? "border-danger focus-within:border-danger focus-within:ring-danger-soft" : "border-line"),
    attach: "absolute bottom-1 end-1 size-7 text-muted hover:text-ink",
    ...FILE_REFUSALS_UI,
    // On the field's bottom edge, clear of the paperclip.
    refusals: mergeClass(FILE_REFUSALS_UI.refusals, "inset-x-2 bottom-1.5 pe-9"),
  }
}
</script>

<script setup lang="ts">
/*
 * What an editor field adds to its text once it takes files: the paperclip in
 * its corner and the refused files said on its bottom edge. Shared by
 * LpRichEditor's field and EditorField (LpTextarea's inline pictures), along
 * with the field's styles below.
 */
import { computed, ref } from "vue"
import FileRefusals, { FILE_REFUSALS_LABELS, type FileRefusalsLabels } from "../components/FileRefusals.vue"
import LpButton from "../components/LpButton.vue"
import LpIcon from "../components/LpIcon.vue"
import LpTooltip from "../components/LpTooltip.vue"
import { useLabels } from "../composables/useLpConfig"
import type { useEditorAttachments } from "./attachments"

const props = defineProps<{
  attachments: ReturnType<typeof useEditorAttachments>
  editable: boolean
  /** Resolved classes of the paperclip and the refusals. */
  ui: Partial<Record<EditorFieldPart, string>>
  /** The paperclip's wording. */
  attachLabel: string
  refusalLabels?: Partial<FileRefusalsLabels>
  /** Where the picker's files go: the editable element, for focus to return to. */
  near?: () => globalThis.Node | null | undefined
}>()

const refusals = ref<InstanceType<typeof FileRefusals> | null>(null)
const limits = useLabels<FileRefusalsLabels>("fileRefusals", FILE_REFUSALS_LABELS, () => props.refusalLabels)
// The paperclip stays a stop (aria-disabled, not disabled) once full, so its tip can say why.
const tip = computed(() =>
  props.attachments.full.value ? limits.value.full.replace("{limit}", String(props.attachments.limit.value)) : props.attachLabel,
)

defineExpose({
  show: (...args: Parameters<InstanceType<typeof FileRefusals>["show"]>) => refusals.value?.show(...args),
  overLimit: (n: number, limit: number) => refusals.value?.overLimit(n, limit),
})
</script>

<template>
  <LpTooltip v-if="editable" :content="tip" label>
    <LpButton
      variant="ghost"
      size="xs"
      square
      :class="ui.attach"
      data-part="attach"
      :aria-label="tip"
      :aria-disabled="attachments.full.value ? 'true' : undefined"
      :data-full="attachments.full.value ? '' : undefined"
      @click="attachments.pick(near?.())"
    >
      <LpIcon name="lucide:paperclip" :size="16" />
    </LpButton>
  </LpTooltip>
  <FileRefusals ref="refusals" :ui="ui" :labels="refusalLabels" :max-bytes="attachments.maxBytes()" :max-files="attachments.limit.value" />
</template>

<style>
.lp-rich-doc.lp-rich-field {
  min-height: calc(var(--lp-rows, 1) * 1.5em + 1rem);
  max-height: calc(var(--lp-max-rows, 8) * 1.5em + 1rem);
  overflow-y: auto;
  padding: 0.5rem 0.75rem;
  font-size: inherit;
  line-height: 1.5;
  color: var(--color-ink);
  outline: none;
  container-type: normal;
}
.lp-rich-frame[data-attach] .lp-rich-field {
  padding-inline-end: 2.5rem;
}
.lp-rich-doc.lp-rich-field > * + * {
  margin-top: 0;
}
/* The placeholder, the document's and the field's. */
.lp-rich-doc .is-empty::before {
  content: attr(data-placeholder);
  float: left;
  height: 0;
  pointer-events: none;
  color: color-mix(in srgb, var(--color-muted) 70%, transparent);
}
</style>
