/*
 * A document out of the editor without an editor: for an export, a print
 * view, a search index, a mail. The stored form (TipTap JSON, or a shared
 * Yjs document as the server keeps it) is read with the same plugins the
 * editor uses, so the HTML is what the editor's own nodes write (a callout,
 * a column layout, a placed image with its caption), not a second renderer
 * that drifts from it.
 *
 * Nothing is mounted and nothing in the source is changed: a Yjs document is
 * read, never bound, so a node the plugins do not know cannot be dropped from
 * it the way a live binding would. Such a node is left out of the HTML (its
 * text kept when it has any), as is a mark nobody knows.
 */
import { getSchema, type JSONContent } from "@tiptap/core"
import { DOMSerializer, Node as PmNode, type Schema } from "@tiptap/pm/model"
import { yXmlFragmentToProsemirrorJSON } from "@tiptap/y-tiptap"
import * as Y from "yjs"
import { outlineOf } from "./anchors"
import { defaultEditorPlugins, imagePlugin } from "./basics"
import { resolvePlugins, type EditorPlugin } from "./blocks"

/**
 * What `documentJSON` and `renderDocument` read: TipTap JSON, a Yjs update
 * (the bytes a server keeps, `Y.encodeStateAsUpdate`), or a `Y.Doc` made with
 * the same `yjs` the kit loads (another copy of the library cannot be read:
 * hand its update bytes instead).
 */
export type DocumentSource = JSONContent | Y.Doc | Uint8Array

export interface DocumentJSONOptions {
  /** The Yjs fragment the document lives in. Default `"default"`, the one `LpRichEditor` binds. */
  field?: string
}

export interface RenderDocumentOptions extends DocumentJSONOptions {
  /**
   * The editor's plugins, as given to `LpRichEditor`: they decide what each
   * node writes. Default `defaultEditorPlugins()` with images.
   */
  plugins?: EditorPlugin[]
  /**
   * Give headings the ids the editor gives them (`h-rules`, `h-rules-2`), so
   * a table of contents in the export links to them. Default true.
   */
  headingIds?: boolean
  /** The document to build the HTML in, where there is no global one (a server with a DOM library). */
  document?: Document
}

const DEFAULT_FIELD = "default"

/* The stock plugins with images, which an export needs even where the editor uploads none. */
const exportPlugins = () => [...defaultEditorPlugins(), imagePlugin({ upload: () => Promise.reject(new Error("No upload while rendering")) })]

const isYDoc = (source: DocumentSource): source is Y.Doc => typeof (source as Y.Doc).getXmlFragment === "function"

/**
 * The document as TipTap JSON, from JSON (returned as it is), a Yjs document
 * or a Yjs update. An empty or missing fragment reads as an empty document.
 */
export function documentJSON(source: DocumentSource, options: DocumentJSONOptions = {}): JSONContent {
  const bytes = source instanceof Uint8Array
  if (!bytes && !isYDoc(source)) return source
  const field = options.field ?? DEFAULT_FIELD
  const doc = bytes ? new Y.Doc() : source
  try {
    if (bytes) Y.applyUpdate(doc, source)
    const json = yXmlFragmentToProsemirrorJSON(doc.getXmlFragment(field)) as JSONContent
    return json.content?.length ? json : { type: "doc", content: [{ type: "paragraph" }] }
  } finally {
    if (bytes) doc.destroy()
  }
}

/* Only what the schema knows: an unknown node gives up its children in its place, an unknown mark goes. */
function known(node: JSONContent, schema: Schema): JSONContent[] {
  if (node.type === "text" && !node.text) return []
  const marks = node.marks?.filter((mark) => !!schema.marks[mark.type])
  const content = node.content?.flatMap((child) => known(child, schema))
  if (!node.type || !schema.nodes[node.type]) return content ?? []
  return [{ ...node, ...(node.marks ? { marks } : {}), ...(node.content ? { content } : {}) }]
}

/**
 * The document as HTML, written by the editor's own nodes. Needs a DOM (a
 * browser, or `document` from a DOM library on a server). Wrap it in an
 * element with the class `lp-rich-doc` where the kit's CSS is loaded to give
 * it the editor's look; images carry their placement inline and read right
 * without it.
 *
 *   const html = renderDocument(await api.pageState(id), { plugins })
 */
export function renderDocument(source: DocumentSource, options: RenderDocumentOptions = {}): string {
  const resolved = resolvePlugins(options.plugins ?? exportPlugins(), { collaborative: false, placeholder: () => "" })
  const schema = getSchema(resolved.extensions)
  const root = documentJSON(source, options)
  const [doc] = known(root.type === "doc" ? root : { type: "doc", content: [root] }, schema)
  const node = PmNode.fromJSON(schema, doc ?? { type: "doc", content: [] })
  const page = options.document ?? globalThis.document
  if (!page) throw new Error("renderDocument needs a DOM: pass `document` where there is no global one")
  const container = page.implementation.createHTMLDocument("").createElement("div")
  container.appendChild(DOMSerializer.fromSchema(schema).serializeFragment(node.content, { document: container.ownerDocument }))
  if (options.headingIds !== false) {
    const ids = outlineOf(node).map((heading) => heading.id)
    const headings = container.querySelectorAll("h1, h2, h3, h4, h5, h6")
    if (headings.length === ids.length) headings.forEach((heading, i) => heading.setAttribute("id", ids[i]!))
  }
  return container.innerHTML
}
