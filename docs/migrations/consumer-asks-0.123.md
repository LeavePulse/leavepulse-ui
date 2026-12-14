# Behaviour to check in 0.123.0

No API was removed. Two defaults changed on their own: option search now
matches words in any order and ignores accents, and the editor offers and
keeps headings down to h6. Both are listed below with what to check.

## Options: `keywords`, and one search for all of them

`LpOptionBase` has `keywords?: readonly string[]`: words an option answers to
in a search, never shown (other names, an id, a translation).

- LpSelect (`searchable`, single and `multiple`), LpAutocomplete, LpTagsInput's
  suggestions, LpTreeSelect (`keywords` on a `TreeSelectNode`) and LpFileTree's
  search (`keywords` on a `FileNode`) match the label (the value when there is
  none), the description and the keywords.
- What changed for every consumer: the select, autocomplete and tag
  suggestions used to take the query as one substring ("new y" had to appear
  as written). Now each word of the query has to appear, in any order, and
  case and accents are ignored: "е" finds "ё", "cafe" finds "Café", "york new"
  finds "New York". A list that relied on the exact substring finds a little
  more than before; nothing it found before is lost. LpFileTree's search stays
  one substring (a path like `src/comp` is typed with its slash) but now folds
  case and accents too and reads `keywords`.
- `LpLocaleSelect` gives each language its code as a keyword ("de" finds
  Deutsch).
- `optionMatches(option, query)` is exported: the same test for an app that
  filters its own list (server-side search, a custom list).
- Server-side search (`v-model:searchTerm`, `load`) is untouched: the app's
  answer is shown as it is.

## Editor: headings h1 to h6

- `textPlugin` (and so `defaultEditorPlugins`) offers six heading blocks
  instead of three. The menus (`/`, Insert, Turn into, the toolbar) list
  Heading 4, 5 and 6 as well; `####` and Mod+Alt+4..6 make them.
  `textPlugin({ headingLevels: [1, 2, 3] })` keeps the old menus.
- Every h1-h6 is read when pasted or set as HTML (a Word import). A level
  outside `headingLevels` takes the deepest allowed level above it
  (`headingLevelFor(level, levels)`), so under `[1, 2, 3]` an h4-h6 becomes an
  h3 instead of a paragraph. Markdown `####` does the same.
- A stored heading whose level is not in the list is drawn at that nearest
  level (it used to be drawn as an h1); its stored level is not rewritten, so
  a document shared by editors with different lists keeps every level.
- New exports: `HEADING_LEVELS`, `headingLevelFor`, `type HeadingLevel`. The
  `editorBlocks` labels have `heading4`..`heading6` (all bundled packs).
- `@tiptap/extension-heading` is now a direct dependency (it already came with
  `@tiptap/starter-kit`).

## Editor: images keep their own size

- An image with no stored width is drawn at its own size, never wider than the
  column, instead of filling the column. Its caption takes the picture's width
  (at least 8rem) rather than widening it. A width set by dragging an edge is
  kept as before.
- An app that overrode this with CSS (`.lp-image img { width: auto }` or
  similar) can drop the override.
- The image's HTML (copy, `editor.getHTML()`, `renderDocument`) is now a
  `<figure data-lp-image>` with the `<img>`, a `<figcaption>` when there is a
  caption, and the width and placement as inline style and `data-width` /
  `data-align`. Pasting it back reads the figure whole; a bare `<img>` from
  older HTML or another app is still read. An app that parsed `getHTML()`
  looking for `img[data-width]` should read the figure instead.

## Editor: a document as HTML without an editor

```ts
import { documentJSON, renderDocument } from "@leavepulse/ui/editor"

const html = renderDocument(await api.pageState(id), { plugins }) // Yjs update bytes
const json = documentJSON(update)                                 // TipTap JSON
```

- `source`: TipTap JSON, a `Y.Doc` made with the same `yjs` the kit loads, or a
  Yjs update (`Uint8Array`, what a server keeps). `field` picks the Yjs
  fragment; the default `"default"` is the one LpRichEditor binds.
- `plugins` should be the editor's own (they decide what each node writes);
  the default is `defaultEditorPlugins()` with images.
- Nothing is mounted and the source is never changed. A node or mark the
  plugins do not know is left out (an unknown node's text is kept).
- Headings get the ids the editor gives them (`headingIds: false` turns that
  off). Wrap the HTML in `.lp-rich-doc` where the kit's CSS is loaded for the
  editor's look; images carry their placement inline.
- Needs a DOM: in a browser it uses the page's; on a server pass `document`
  from a DOM library.

## Drafts: `data` in the meta, and discarding without the form

- `useFormDraft({ ..., data: () => ({ route: "ban", params: { id } }) })`
  keeps the app's facts in the draft's meta as `meta.data` (plain JSON, read
  on every write). `DraftMeta.data` comes back from `listFormDrafts`,
  `useDraftPeek(key).meta` and reaches a remote `DraftStorage` in `set`'s
  `meta`, so an "Unfinished" list can open the form again without a table of
  key patterns. An empty object or a non-object is left out.
- `discardFormDraft(key, { storage? })` forgets a draft without mounting its
  form: gone locally at once, from the remote store after the usual pause
  (retried like any write). Replaces mounting a bare
  `useFormDraft({ key: "", value: () => null })` only to call `discard(key)`.

## LpFileTree: which rows rename, and by whose rules

- `canRename(node)`: with `renamable`, F2 and the exposed `rename(id)` pass by
  rows it refuses (default: every row that is not `disabled`).
- `validateRename(name, node, siblings)`: return a message to refuse the typed
  name, anything else to accept. It replaces the default rules (no slash or
  backslash, no name a sibling has), so titles may hold "/" and repeat. An
  empty name is refused either way, an unchanged one is not checked. It runs
  as the name is typed.
- Why a name is refused now shows beside the field (part `renameError`,
  `role="alert"`, tied to the field by `aria-describedby`), not only as a red
  border. New `fileTree` labels: `renameEmpty`, `renameSeparator`,
  `renameDuplicate` (`{name}`), in all bundled packs.

## LpEditable: `edit()` and `cancel()`

A ref now exposes `edit()` (opens the field as a click would, from a "Rename"
menu item or a button; it waits for a closing menu to hand focus back, so the
field is not blurred shut) and `cancel()` (closes an open field, text put
back). `edit()` does nothing while disabled, read-only or saving.
