<script setup lang="ts">
/*
 * A plain-text field whose files sit in the text, at the caret, like words:
 * "see [picture] here". What LpTextarea draws with `attachmentsPlace="inline"`,
 * loaded on first use (a dynamic import), so an app that never puts pictures
 * in its text never loads an editor.
 *
 * Only what such a field needs (field.ts): paragraphs, Shift+Enter's line
 * break, undo, the placeholder and the attachments node. The frame, paperclip
 * and refused files are LpRichEditor's field's (EditorFieldTools), the files'
 * handling its attachments plugin's (useEditorAttachments).
 *
 * It speaks the textarea's language: `v-model` is the plain text, each file
 * standing in it as "[name]", and `v-model:files` the files in the order the
 * text holds them (see inlineText.ts for how a text set from outside is read).
 */
import type { Editor } from "@tiptap/core"
import { EditorContent, useEditor } from "@tiptap/vue-3"
import { computed, ref, watch } from "vue"
import type { FileRefusalsLabels } from "../components/FileRefusals.vue"
import type { ContextMenuItemDef } from "../components/LpContextMenu.vue"
import type { UseMenuItems } from "../components/menuItems"
import { joinMenus } from "../components/menuText"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import { fieldMenuPlan, type FieldMenuKey } from "../composables/useFieldMenu"
import type { FileRejection } from "../composables/useFileDrop"
import { mergeClass } from "../composables/useMergedClass"
import { useEditorAttachments } from "./attachments"
import EditorFieldTools, { fieldUi } from "./EditorFieldTools.vue"
import { fieldExtensions } from "./field"
import { inlineDoc } from "./inlineText"

/** Its parts, as LpTextarea names them: the frame, the editable text (control), the paperclip, the refused files. */
type Part = "frame" | "control" | "attach" | "refusals" | "refused"

const props = withDefaults(
  defineProps<{
    modelValue?: string
    placeholder?: string
    /** Lines shown when empty. */
    rows?: number
    /** Lines it grows to before it scrolls. */
    maxRows?: number
    editable?: boolean
    invalid?: boolean
    accept?: string
    maxBytes?: number
    maxFiles?: number
    attachLabel: string
    removeLabel: string
    refusalLabels?: Partial<FileRefusalsLabels>
    /** Resolved classes per part, laid over the field's own. */
    ui?: Partial<Record<Part, string>>
    /** Attributes of the editable element: id, aria-describedby, aria-invalid, aria-label… */
    attributes?: Record<string, string | undefined>
    /** The kit's right-click menu (also Shift+F10 / the menu key), as on LpTextarea; false leaves the browser's. */
    menu?: boolean
    /** The app's own items, below the field's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { modelValue: "", placeholder: "", rows: 1, maxRows: 8, editable: true, maxFiles: 10, refusalLabels: undefined, ui: undefined, attributes: undefined, menu: true, menuItems: undefined },
)

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void
  (e: "rejected", reason: FileRejection[]): void
}>()
const files = defineModel<File[]>("files", { default: () => [] })

const own = computed(() => fieldUi(props.invalid))
const frameClass = computed(() => mergeClass(own.value.field, props.ui?.frame))
const toolsUi = computed(() => ({
  attach: mergeClass(own.value.attach, props.ui?.attach),
  refusals: mergeClass(own.value.refusals, props.ui?.refusals),
  refused: mergeClass(own.value.refused, props.ui?.refused),
}))

const editableAttributes = () => {
  const out: Record<string, string> = { class: mergeClass("lp-rich-doc lp-rich-field", props.ui?.control), "aria-multiline": "true", "data-part": "control" }
  for (const [name, value] of Object.entries(props.attributes ?? {})) if (value !== undefined) out[name] = value
  return out
}

// The text last told to the app, so its own echo coming back is not set again.
let told = props.modelValue
function tell(target: Editor) {
  const text = target.getText({ blockSeparator: "\n" })
  if (text === told) return
  told = text
  emit("update:modelValue", text)
}

const editor = useEditor({
  editable: props.editable,
  content: inlineDoc(props.modelValue, files.value),
  extensions: fieldExtensions({ placeholder: () => props.placeholder }),
  editorProps: { attributes: editableAttributes },
  onCreate: ({ editor: created }) => {
    attachments.fromText(created)
    tell(created)
  },
  onUpdate: ({ editor: changed }) => {
    attachments.fromText(changed)
    tell(changed)
  },
})

const tools = ref<InstanceType<typeof EditorFieldTools> | null>(null)
const attachments = useEditorAttachments(editor, files, {
  options: () => ({ accept: props.accept, maxBytes: props.maxBytes, maxFiles: props.maxFiles }),
  enabled: () => props.editable,
  removeLabel: () => props.removeLabel,
  onRejected: (refused) => {
    tools.value?.show(refused)
    emit("rejected", refused)
  },
  onOverLimit: (n, limit) => tools.value?.overLimit(n, limit),
})

/* A text set from outside: its markers become chips again (inlineText.ts). */
watch(
  () => props.modelValue,
  (value) => {
    const target = editor.value
    if (!target || value === told) return
    told = value
    target.commands.setContent(inlineDoc(value, files.value), { emitUpdate: true })
  },
)
watch(
  () => props.editable,
  (value) => editor.value?.setEditable(value),
)
// The editable's attributes are read on each update; a change of them alone redraws them.
watch([() => props.attributes, () => props.ui?.control], () => editor.value?.setOptions({}), { deep: true })

/*
 * The right-click menu: the textarea's own (undo, redo, cut, copy, paste,
 * select all, clear), worked through the editor's commands, so a picture in
 * the text is cut, copied and cleared with the words around it. Loaded on the
 * first right-click, as a textarea's is.
 */
function fieldItems(m: UseMenuItems, target: Editor): ContextMenuItemDef[] {
  const l = m.labels.value
  const { from, to, empty } = target.state.selection
  const all = target.state.doc.textBetween(0, target.state.doc.content.size, "\n")
  // Cut and Copy take the selection, or the whole text when nothing is selected, as in a textarea.
  const range = () => (empty ? { from: 0, to: target.state.doc.content.size } : { from, to })
  const take = () => {
    const r = range()
    return target.state.doc.textBetween(r.from, r.to, "\n")
  }
  const actions: Record<FieldMenuKey, () => void> = {
    undo: () => target.chain().focus().undo().run(),
    redo: () => target.chain().focus().redo().run(),
    cut: () => {
      m.copyText(take())
      target.chain().focus().deleteRange(range()).run()
    },
    copy: () => m.copyText(take()),
    paste: () => m.pasteText((text) => (target.commands.focus(), target.view.pasteText(text))),
    selectAll: () => target.chain().focus().selectAll().run(),
    clear: () => target.chain().focus().clearContent(true).run(),
    reset: () => {},
  }
  const look: Record<FieldMenuKey, Pick<ContextMenuItemDef, "label" | "icon" | "shortcut">> = {
    undo: { label: l.undo, icon: "lucide:rotate-ccw", shortcut: "Ctrl+Z" },
    redo: { label: l.redo, icon: "lucide:rotate-cw", shortcut: "Ctrl+Shift+Z" },
    cut: { label: l.cut, icon: "lucide:scissors", shortcut: "Ctrl+X" },
    copy: { label: l.copy, icon: "lucide:copy", shortcut: "Ctrl+C" },
    paste: { label: l.paste, icon: "lucide:clipboard", shortcut: "Ctrl+V" },
    selectAll: { label: l.selectAll, icon: "lucide:check-check", shortcut: "Ctrl+A" },
    clear: { label: l.clear, icon: "lucide:eraser" },
    reset: { label: l.reset, icon: "lucide:history" },
  }
  const plan = fieldMenuPlan({
    editable: props.editable,
    copyable: true,
    history: true,
    canUndo: target.can().undo(),
    canRedo: target.can().redo(),
    empty: target.isEmpty && !all,
    hasDefault: false,
    atDefault: false,
  })
  return plan.map((step) => ({ ...look[step.key], disabled: step.disabled, separatorBefore: step.separatorBefore, onSelect: actions[step.key] }))
}
const menuHost = useMenuHost(
  (event) => {
    const target = editor.value
    if (!props.menu || !target || !target.view.dom.contains(event.target as Node)) return null
    // A right-click outside the selection moves the caret there, as in a textarea.
    const at = event.clientX || event.clientY ? target.view.posAtCoords({ left: event.clientX, top: event.clientY }) : null
    const { from, to } = target.state.selection
    if (at && (at.pos < from || at.pos > to)) target.commands.setTextSelection(at.pos)
    return target
  },
  (m, target) => joinMenus(fieldItems(m, target), props.menuItems),
  { touch: false },
)

defineExpose({ editor, focus: () => editor.value?.commands.focus() })
</script>

<template>
  <div
    :class="frameClass"
    data-part="frame"
    :data-dragging="attachments.dragging.value ? '' : undefined"
    :data-attach="editable ? '' : undefined"
    :style="{ '--lp-rows': rows, '--lp-max-rows': maxRows }"
    data-lp-editor-field
    @dragenter="attachments.onDragOver"
    @dragover="attachments.onDragOver"
    @dragleave="attachments.onDragLeave"
    @drop.capture="attachments.onDrop"
  >
    <EditorContent :editor="editor" class="min-w-0 flex-1" @contextmenu="menuHost.onContextMenu" />
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
    <EditorFieldTools
      ref="tools"
      :attachments="attachments"
      :editable="editable"
      :ui="toolsUi"
      :attach-label="attachLabel"
      :refusal-labels="refusalLabels"
      :near="() => editor?.view.dom"
    />
  </div>
</template>
