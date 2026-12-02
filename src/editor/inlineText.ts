/*
 * The plain-text form of a field with files in its text, and back: what
 * LpTextarea's `attachmentsPlace="inline"` speaks through `v-model`. Each file
 * stands in the text as "[name]" (the attachments plugin's default plain
 * text), lines are paragraphs. No editor here: plain data, so the textarea can
 * read a string with markers without loading TipTap.
 *
 * - A marker becomes a chip only for a file in `files` with that name, each
 *   file once, first come first served; any other "[...]" stays text.
 * - A name holding "[", "]" or a line break cannot be told from the text
 *   around it: its marker stays text, and its file goes to the end.
 * - Files no marker names are not dropped: their chips go at the end of the
 *   text, so the field never loses a file the app handed it.
 */
import { attachmentKey } from "../composables/useAttachments"

/** One piece of a line: text, or a file standing in it. */
export type InlinePiece = { text: string } | { file: File }

const MARKER = /\[([^[\]\n]+)\]/g

/** The text cut into lines of pieces: each "[name]" of a file in `files` (each file once) becomes that file. */
export function inlinePieces(text: string, files: readonly File[]): InlinePiece[][] {
  const unused = [...files]
  const lines = text.split("\n").map((line) => {
    const pieces: InlinePiece[] = []
    let at = 0
    for (const match of line.matchAll(MARKER)) {
      const index = unused.findIndex((file) => file.name === match[1])
      if (index < 0) continue
      if (match.index > at) pieces.push({ text: line.slice(at, match.index) })
      pieces.push({ file: unused.splice(index, 1)[0]! })
      at = match.index + match[0].length
    }
    if (at < line.length) pieces.push({ text: line.slice(at) })
    return pieces
  })
  // Files no marker named keep their chips, at the end of the text.
  if (unused.length) lines[lines.length - 1]!.push(...unused.map((file) => ({ file })))
  return lines
}

/** The files a text names, in its order, the unnamed ones after them (what `v-model:files` holds). */
export function inlineFiles(text: string, files: readonly File[]): File[] {
  return inlinePieces(text, files).flatMap((line) => line.flatMap((piece) => ("file" in piece ? [piece.file] : [])))
}

/** The plain text of pieces: a file as "[name]", lines joined by "\n". */
export function inlineText(lines: InlinePiece[][]): string {
  return lines.map((line) => line.map((piece) => ("file" in piece ? `[${piece.file.name}]` : piece.text)).join("")).join("\n")
}

/** The text without its files' markers: a draft kept across a reload, where a file cannot go. */
export function inlineTextWithoutFiles(text: string, files: readonly File[]): string {
  return inlinePieces(text, files)
    .map((line) => line.map((piece) => ("file" in piece ? "" : piece.text)).join(""))
    .join("\n")
}

/** A TipTap-shaped document of the text (paragraphs of text and `attachment` nodes keyed by attachmentKey). */
export function inlineDoc(text: string, files: readonly File[]) {
  return {
    type: "doc",
    content: inlinePieces(text, files).map((line) => ({
      type: "paragraph",
      ...(line.length
        ? {
            content: line.map((piece) =>
              "file" in piece ? { type: "attachment", attrs: { id: attachmentKey(piece.file) } } : { type: "text", text: piece.text },
            ),
          }
        : {}),
    })),
  }
}
