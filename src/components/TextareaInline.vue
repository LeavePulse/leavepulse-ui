<script lang="ts">
import { markRaw, shallowRef } from "vue"
import type EditorFieldType from "../editor/EditorField.vue"

/*
 * EditorField, loaded once per page on the first inline textarea. A dynamic
 * import of the module itself (not of the editor's index): the build makes it
 * a chunk of its own, holding the field's few TipTap pieces and nothing of the
 * document editor, so the kit's main entry does not grow and an app that never
 * asks for inline pictures never downloads an editor.
 */
const loaded = shallowRef<typeof EditorFieldType | null>(null)
let loading: Promise<void> | null = null
function load() {
  loading ??= import("../editor/EditorField.vue").then(
    (module) => void (loaded.value = markRaw(module.default)),
    () => void (loading = null),
  )
  return loading
}
</script>

<script setup lang="ts">
/*
 * LpTextarea's `attachmentsPlace="inline"`: the pictures sit in the text at
 * the caret, like a word, which a <textarea> cannot draw. Until the field has
 * loaded, a plain textarea as tall holds its place and takes the typing; then
 * the field swaps in (LpSwap) with what was typed, the caret at its end.
 */
import { onMounted, ref, watch } from "vue"
import type { FileRejection } from "../composables/useFileDrop"
import { mergeClass } from "../composables/useMergedClass"
import LpSwap from "./LpSwap.vue"

type FieldProps = Omit<InstanceType<typeof EditorFieldType>["$props"], "modelValue" | "files" | "onUpdate:modelValue" | "onUpdate:files" | "onRejected">

const props = defineProps<{
  modelValue?: string
  /** EditorField's props, the text and files aside. */
  field: FieldProps & { class?: string; style?: unknown }
  /** The stand-in textarea's attributes (LpTextarea's own). */
  box: Record<string, unknown>
  /** The stand-in's classes: the textarea's control. */
  control: string
}>()
const emit = defineEmits<{
  (e: "update:modelValue", value: string): void
  (e: "rejected", reason: FileRejection[]): void
}>()
const files = defineModel<File[]>("files", { default: () => [] })

// The field's text runs 1.5 lines high, so the stand-in does too and nothing jumps when they swap.
const standIn = () => ({ ...props.box, class: mergeClass(props.control, "resize-none leading-normal") })

const box = ref<HTMLTextAreaElement | null>(null)
const fieldEl = ref<{ focus: () => void } | null>(null)
let refocus = false
watch(loaded, () => {
  const el = box.value
  refocus = !!el && el.ownerDocument.activeElement === el
})
watch(fieldEl, (now) => {
  if (!now || !refocus) return
  refocus = false
  now.focus()
})
onMounted(load)
</script>

<template>
  <LpSwap :swap-key="loaded ? 'field' : 'box'">
    <component
      :is="loaded"
      v-if="loaded"
      ref="fieldEl"
      v-bind="field"
      v-model:files="files"
      :model-value="modelValue ?? ''"
      @update:model-value="(text: string) => emit('update:modelValue', text)"
      @rejected="(reason: FileRejection[]) => emit('rejected', reason)"
    />
    <textarea
      v-else
      ref="box"
      v-bind="standIn()"
      :value="modelValue"
      data-lp-textarea-standin
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    />
  </LpSwap>
</template>
