/*
 * The smallest editor a text field with files in it needs: paragraphs of
 * plain text, Shift+Enter's line break, undo, a placeholder, and the
 * attachments node. Each piece is imported from its own package, never through
 * StarterKit or the editor's index, so EditorField (LpTextarea's
 * `attachmentsPlace="inline"`) loads this and nothing of the document editor:
 * no marks, lists, tables, menus, markdown or collaboration.
 */
import type { AnyExtension } from "@tiptap/core"
import Document from "@tiptap/extension-document"
import HardBreak from "@tiptap/extension-hard-break"
import Paragraph from "@tiptap/extension-paragraph"
import Text from "@tiptap/extension-text"
import { Placeholder } from "@tiptap/extensions/placeholder"
import { UndoRedo } from "@tiptap/extensions/undo-redo"
import { attachmentsPlugin, type AttachmentsPluginOptions } from "./attachments"

export function fieldExtensions(options: { placeholder: () => string; attachments?: AttachmentsPluginOptions }): AnyExtension[] {
  const attachments = attachmentsPlugin(options.attachments).extensions
  return [
    Document,
    Paragraph,
    Text,
    HardBreak,
    UndoRedo,
    Placeholder.configure({ placeholder: options.placeholder }),
    ...(Array.isArray(attachments) ? attachments : []),
  ]
}
