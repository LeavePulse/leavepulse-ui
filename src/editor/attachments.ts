/*
 * Attachments: files that sit in the text like words. A paste or a drop of
 * files puts one inline chip per file at the caret (or where they were
 * dropped), between the words around it: "see [screenshot] here". The node
 * keeps only a reference to the file (its attachment key: name, size and
 * modification time), never the bytes; the editor keeps the files themselves
 * in `v-model:files`, in the order they appear in the text.
 *
 *   <LpRichEditor variant="field" v-model="doc" v-model:files="files" :plugins="[textPlugin(), attachmentsPlugin({ accept: 'image/*' })]" />
 *
 * - The text is the truth: deleting a chip (Backspace or Delete beside it, its
 *   menu's Remove, a cut) drops its file, an undo brings both back, and an
 *   edited copy (LpImageEditor, from the chip's menu) takes the original's
 *   place in both. A file taken out of `files` from outside leaves the text too.
 * - Every route goes through useAttachments: `accept`, `maxBytes`, `maxFiles`,
 *   duplicates and rejections behave as in LpTextarea and LpChatComposer: a
 *   refused file (one past `maxFiles` too) is shown and said in the field
 *   (FileRefusals) and the paperclip's tip says the limit once it is reached.
 *   Files set from outside past `maxFiles` stay in the text, their chips
 *   marked over the limit.
 * - The node view is FileChip in its inline look. With the chip selected
 *   (arrow onto it, or click beside it) Enter opens it and Shift+F10 its menu.
 * - A chip deleted from the text fades and closes up its gap instead of
 *   blinking out: a ghost of it plays chipLeave where it stood (a widget
 *   decoration, never part of the document). Reduced motion: no ghost.
 */
import { mergeAttributes, Node, type Editor, type JSONContent } from "@tiptap/core"
import type { Node as PMNode } from "@tiptap/pm/model"
import { NodeSelection, Plugin, PluginKey, type EditorState } from "@tiptap/pm/state"
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view"
import { VueNodeViewRenderer } from "@tiptap/vue-3"
import { computed, markRaw, onBeforeUnmount, shallowRef, type Ref, type ShallowRef, watch } from "vue"
import { chipLeave } from "../components/chipLeave"
import { prefersReducedMotion } from "../composables/easing"
import { attachmentKey, useAttachments } from "../composables/useAttachments"
import { pastedFiles, type FileRejection } from "../composables/useFileDrop"
import type { EditorPlugin } from "./blocks"
import EditorAttachment from "./EditorAttachment.vue"

export const ATTACHMENT = "attachment"

export interface AttachmentsPluginOptions {
  /** Same syntax as a file input's: "image/*", ".pdf,.txt". Empty takes anything. */
  accept?: string
  /** Largest file taken, in bytes; bigger ones are rejected. */
  maxBytes?: number
  /** How many files the text may hold. Default 10. */
  maxFiles?: number
  /**
   * How a file reads in the text's plain form (`getText()`, a copy as plain
   * text): by default "[name]".
   */
  text?: (file: File | undefined, id: string) => string
}

/** What the node view and the keys ask of the editor that keeps the files. */
export interface AttachmentHost {
  file: (id: string) => File | undefined
  preview: (file: File) => string | undefined
  /** All the files, for the lightbox to page through. */
  files: () => File[]
  remove: (id: string) => void
  replace: (id: string, next: File) => void
  removeLabel: () => string
  /** Past `maxFiles` (the files set from outside outnumber it): its chip is marked. */
  over: (id: string) => boolean
  /** Takes the files of a paste at the caret; true when the paste was nothing else. */
  paste: (event: ClipboardEvent) => boolean
}

export interface AttachmentStorage {
  /**
   * Set by the editor once it is up, after the first chips may already be drawn: hence a ref.
   * Handed out by a function, never kept as a field: an editor that ends up inside Vue's
   * reactivity (plugins kept in reactive state) would have the field unwrapped to its value.
   */
  host: () => ShallowRef<AttachmentHost | null>
  /** The chip drawn for each id, for the ghost a deleted one leaves. */
  drawn: Map<string, HTMLElement>
}

const ghostKey = new PluginKey<DecorationSet>("lpAttachmentGhosts")

export const storageOf = (editor: Editor): AttachmentStorage | undefined =>
  (editor.storage as unknown as Record<string, AttachmentStorage | undefined>)[ATTACHMENT]

/** The attachment ids in a document, in reading order. */
export function attachmentIds(doc: PMNode): string[] {
  const ids: string[] = []
  doc.descendants((node) => {
    if (node.type.name === ATTACHMENT) ids.push(String(node.attrs.id))
  })
  return ids
}

function positionsOf(doc: PMNode, id?: string): { pos: number; node: PMNode }[] {
  const found: { pos: number; node: PMNode }[] = []
  doc.descendants((node, pos) => {
    if (node.type.name === ATTACHMENT && (id === undefined || node.attrs.id === id)) found.push({ pos, node })
  })
  return found
}

/* A ghost of a deleted chip: a copy of how it was drawn, closing up as it fades. */
function ghost(view: EditorView, storage: AttachmentStorage, id: string, key: string) {
  const el = view.dom.ownerDocument.createElement("span")
  el.className = "lp-attachment lp-attachment-ghost"
  el.setAttribute("aria-hidden", "true")
  el.contentEditable = "false"
  const drawn = storage.drawn.get(id)
  if (drawn) el.append(drawn.cloneNode(true))
  const drop = () => {
    if (view.isDestroyed) return
    view.dispatch(view.state.tr.setMeta(ghostKey, { drop: key }).setMeta("addToHistory", false))
  }
  requestAnimationFrame(() => {
    if (!el.isConnected) return
    chipLeave(el, drop)
  })
  return el
}

let ghostSeq = 0

function ghostPlugin(storage: AttachmentStorage) {
  return new Plugin<DecorationSet>({
    key: ghostKey,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, set, before: EditorState) {
        let next = set.map(tr.mapping, tr.doc)
        const meta = tr.getMeta(ghostKey) as { drop?: string } | undefined
        if (meta?.drop) next = next.remove(next.find(undefined, undefined, (spec) => spec.key === meta.drop))
        // A document set from outside (cleared after sending, loaded) goes without ghosts.
        if (!tr.docChanged || tr.getMeta("preventUpdate") || typeof window === "undefined" || prefersReducedMotion()) return next
        const left = new Map<string, number>()
        for (const id of attachmentIds(tr.doc)) left.set(id, (left.get(id) ?? 0) + 1)
        const added: Decoration[] = []
        for (const { pos, node } of positionsOf(before.doc)) {
          const id = String(node.attrs.id)
          const count = left.get(id) ?? 0
          if (count > 0) {
            left.set(id, count - 1)
            continue
          }
          const at = tr.mapping.mapResult(pos)
          const key = `ghost${++ghostSeq}`
          added.push(Decoration.widget(at.pos, (view) => ghost(view, storage, id, key), { key, side: -1, ignoreSelection: true }))
        }
        return added.length ? next.add(tr.doc, added) : next
      },
    },
    props: {
      decorations: (state) => ghostKey.getState(state),
    },
  })
}

export function attachmentsPlugin(options: AttachmentsPluginOptions = {}): EditorPlugin {
  // The plain-text writer is handed the node alone, not its editor: it reads
  // the files of the editor that last took this plugin.
  let latest: AttachmentStorage | null = null
  const node = Node.create<AttachmentsPluginOptions, AttachmentStorage>({
    name: ATTACHMENT,
    group: "inline",
    inline: true,
    atom: true,
    selectable: true,
    draggable: true,
    addOptions: () => options,
    addStorage: () => {
      const host = shallowRef<AttachmentHost | null>(null)
      return markRaw({ host: () => host, drawn: new Map<string, HTMLElement>() })
    },
    addAttributes() {
      return { id: { default: "", parseHTML: (element) => element.getAttribute("data-id") ?? "" } }
    },
    parseHTML() {
      return [{ tag: "span[data-attachment]" }]
    },
    renderHTML({ node: current, HTMLAttributes }) {
      return ["span", mergeAttributes(HTMLAttributes, { "data-attachment": "", "data-id": current.attrs.id })]
    },
    renderText: ({ node: current }) => {
      const id = String(current.attrs.id)
      const file = latest?.host().value?.file(id)
      return options.text ? options.text(file, id) : `[${file?.name ?? id}]`
    },
    renderMarkdown: (current: JSONContent) => `[${String(current.attrs?.id ?? "")}]`,
    addNodeView() {
      return VueNodeViewRenderer(EditorAttachment)
    },
    addKeyboardShortcuts() {
      const selected = (): { pos: number; node: PMNode } | null => {
        const { selection } = this.editor.state
        return selection instanceof NodeSelection && selection.node.type.name === ATTACHMENT ? { pos: selection.from, node: selection.node } : null
      }
      // The chip's own actions reach its node view as events on its DOM.
      const tell = (type: string) => {
        const chip = selected()
        const dom = chip && this.editor.view.nodeDOM(chip.pos)
        if (!dom) return false
        dom.dispatchEvent(new CustomEvent(type))
        return true
      }
      // Beside a chip, Backspace and Delete take it like a character.
      const take = (backward: boolean) => {
        const { selection } = this.editor.state
        if (!selection.empty) return false
        const near = backward ? selection.$from.nodeBefore : selection.$from.nodeAfter
        if (near?.type.name !== ATTACHMENT) return false
        const from = backward ? selection.from - near.nodeSize : selection.from
        return this.editor.commands.deleteRange({ from, to: from + near.nodeSize })
      }
      return {
        Enter: () => tell("lp-attachment-open"),
        Space: () => tell("lp-attachment-open"),
        "Shift-F10": () => tell("lp-attachment-menu"),
        Backspace: () => take(true),
        Delete: () => take(false),
      }
    },
    addProseMirrorPlugins() {
      const storage = this.storage
      latest = storage
      return [
        ghostPlugin(storage),
        new Plugin({
          props: {
            handlePaste: (_view, event) => storage.host().value?.paste(event) ?? false,
            // A drop of files is the editor's to place (see useEditorAttachments); text drops as text.
            handleDrop: (_view, event) => !!event.dataTransfer?.files.length,
          },
        }),
      ]
    },
  })
  return { id: "attachments", extensions: [node] }
}

/** The attachments plugin's options, when the editor has one. */
export function attachmentOptions(extensions: { name: string; options?: unknown }[]): AttachmentsPluginOptions | null {
  const found = extensions.find((extension) => extension.name === ATTACHMENT)
  return found ? ((found.options ?? {}) as AttachmentsPluginOptions) : null
}

/**
 * The editor's side of the plugin: the files it keeps (`v-model:files`), the
 * check every file goes through, and the two kept in step with the text.
 */
export function useEditorAttachments(
  editor: ShallowRef<Editor | undefined> | Ref<Editor | undefined>,
  files: Ref<File[]>,
  setup: {
    options: () => AttachmentsPluginOptions | null
    enabled: () => boolean
    removeLabel: () => string
    /** Every refusal: `accept`, `maxBytes`, and a file with no room left under `maxFiles`. */
    onRejected: (rejected: FileRejection[]) => void
    /** More files in the text than `maxFiles` (set from outside): `n` over `limit`. */
    onOverLimit?: (n: number, limit: number) => void
  },
) {
  // Every file the text has held, so an undo that brings a chip back has its file.
  const known = new Map<string, File>()
  const remember = (list: File[]) => list.forEach((file) => known.set(attachmentKey(file), file))
  remember(files.value)

  let placeAt: number | null = null
  const attach = useAttachments(files, {
    accept: () => setup.options()?.accept,
    maxBytes: () => setup.options()?.maxBytes,
    maxFiles: () => setup.options()?.maxFiles,
    enabled: () => !!setup.options() && setup.enabled(),
    onRejected: setup.onRejected,
    onOverLimit: setup.onOverLimit,
    onAdd: (added) => {
      remember(added)
      const target = editor.value
      if (!target) return
      const at = placeAt ?? target.state.selection.from
      placeAt = null
      const content = added.map((file) => ({ type: ATTACHMENT, attrs: { id: attachmentKey(file) } }))
      target.chain().focus().insertContentAt(at, content).run()
    },
  })

  /** Brings `files` in line with the chips in the text, in their order. */
  function fromText(target: Editor) {
    const ids = [...new Set(attachmentIds(target.state.doc))]
    const next = ids.map((id) => known.get(id)).filter((file): file is File => !!file)
    const same = next.length === files.value.length && next.every((file, i) => file === files.value[i])
    if (!same) files.value = next
  }

  /* A file taken out of (or put in) `files` from outside: the text follows. */
  watch(files, (now) => {
    remember(now)
    const target = editor.value
    if (!target) return
    const keys = new Set(now.map(attachmentKey))
    const inText = new Set(attachmentIds(target.state.doc))
    const gone = positionsOf(target.state.doc).filter(({ node }) => !keys.has(String(node.attrs.id)))
    const fresh = now.filter((file) => !inText.has(attachmentKey(file)))
    if (!gone.length && !fresh.length) return
    const tr = target.state.tr
    for (const { pos, node } of gone.reverse()) tr.delete(pos, pos + node.nodeSize)
    if (fresh.length) {
      const end = tr.doc.content.size - 1
      const type = target.schema.nodes[ATTACHMENT]
      if (type && end >= 0) tr.insert(Math.max(1, end), fresh.map((file) => type.create({ id: attachmentKey(file) })))
    }
    target.view.dispatch(tr)
  })

  const host: AttachmentHost = {
    file: (id) => (files.value.find((file) => attachmentKey(file) === id) ?? known.get(id)),
    preview: attach.preview,
    files: () => files.value,
    remove(id) {
      const target = editor.value
      if (!target) return
      const tr = target.state.tr
      for (const { pos, node } of positionsOf(target.state.doc, id).reverse()) tr.delete(pos, pos + node.nodeSize)
      target.view.dispatch(tr)
      target.commands.focus()
    },
    replace(id, next) {
      const target = editor.value
      const old = known.get(id)
      if (!target || !old) return
      remember([next])
      attach.replace(old, next)
      const tr = target.state.tr
      for (const { pos } of positionsOf(target.state.doc, id)) tr.setNodeAttribute(pos, "id", attachmentKey(next))
      target.view.dispatch(tr)
    },
    removeLabel: setup.removeLabel,
    over: (id) => attach.over.value.some((file) => attachmentKey(file) === id),
    paste: (event) => onPaste(event),
  }

  watch(
    editor,
    (target) => {
      const storage = target && storageOf(target)
      if (storage) storage.host().value = host
    },
    { immediate: true },
  )

  /* A paste of files puts them at the caret; a paste with text in it keeps the text too. */
  function onPaste(event: ClipboardEvent): boolean {
    const target = editor.value
    if (!target || !setup.options() || !pastedFiles(event).length) return false
    placeAt = target.state.selection.from
    attach.onPaste(event)
    placeAt = null
    return event.defaultPrevented
  }
  /* A drop of files puts them where they were dropped. */
  function onDrop(event: DragEvent) {
    const target = editor.value
    if (!target || !setup.options() || !event.dataTransfer?.files.length) {
      attach.onDragLeave(event)
      return
    }
    placeAt = target.view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? null
    attach.onDrop(event)
    placeAt = null
  }
  /* The paperclip: files at the caret. */
  function pick(near?: globalThis.Node | null) {
    attach.pick(near)
  }

  onBeforeUnmount(() => {
    const target = editor.value
    const storage = target && storageOf(target)
    if (storage?.host().value === host) storage.host().value = null
  })

  return {
    active: computed(() => !!setup.options()),
    dragging: attach.dragging,
    full: attach.full,
    limit: attach.limit,
    maxBytes: () => setup.options()?.maxBytes,
    onDragOver: attach.onDragOver,
    onDragLeave: attach.onDragLeave,
    onPaste,
    onDrop,
    pick,
    fromText,
  }
}
