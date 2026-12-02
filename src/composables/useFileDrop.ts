import { computed, ref, toValue, type MaybeRefOrGetter } from "vue"
import { isNode } from "./realm"
import { useSound } from "../sound/useSound"

/*
 * Files arriving at a place by a drop, a paste or a picker: whether a drag is
 * over it, and which of the files it is allowed to keep. LpDropzone and the
 * attachments of LpChatComposer are both built on it.
 *
 *   const drop = useFileDrop({ accept: () => props.accept, onFiles, onRejected })
 *   <div @dragenter="drop.onDragOver" @dragover="drop.onDragOver"
 *        @dragleave="drop.onDragLeave" @drop="onDrop">
 *   function onDrop(e) { const data = drop.onDrop(e); if (data) drop.take(data.files) }
 *
 * The handlers call preventDefault themselves when they take the drag, which
 * is what lets the drop happen at all.
 */

/**
 * A file that was refused, and why: not of an `accept`ed kind, over
 * `maxBytes`, or (attachments) no room left under `maxFiles`.
 */
export interface FileRejection {
  file: File
  cause: "type" | "size" | "count"
}

export interface FileDropOptions {
  /** Same syntax as an input's: "image/*", ".yaml,.yml". Empty takes anything. */
  accept?: MaybeRefOrGetter<string | undefined>
  /** Largest file kept, in bytes. */
  maxBytes?: MaybeRefOrGetter<number | undefined>
  /** Keep only the first file of a batch when false. Default true. */
  multiple?: MaybeRefOrGetter<boolean | undefined>
  disabled?: MaybeRefOrGetter<boolean | undefined>
  /**
   * React only to drags that carry files: text or a link dragged over is left
   * to whatever is under the pointer (a text field takes it as text).
   */
  filesOnly?: MaybeRefOrGetter<boolean | undefined>
  /**
   * A drag the page cannot see is over the place (a desktop shell's native
   * file drag, hit-tested by the app). Lights it the same way.
   */
  dragOver?: MaybeRefOrGetter<boolean | undefined>
  onFiles: (files: File[]) => void
  onRejected?: (rejected: FileRejection[]) => void
}

/** Does the file match an `accept` list? Mirrors the file input's own matching,
 *  so a drop and a browse cannot disagree about what is allowed. */
export function fileMatches(file: File, accept: string | undefined): boolean {
  if (!accept) return true
  return accept.split(",").some((rule) => {
    const pattern = rule.trim().toLowerCase()
    if (!pattern) return false
    if (pattern.startsWith(".")) return file.name.toLowerCase().endsWith(pattern)
    if (pattern.endsWith("/*")) return file.type.startsWith(pattern.slice(0, -1))
    return file.type.toLowerCase() === pattern
  })
}

/** Does the drag carry files (as opposed to text or a link)? */
export function dragCarriesFiles(event: DragEvent): boolean {
  return [...(event.dataTransfer?.types ?? [])].includes("Files")
}

/** The files on a paste, if any. */
export function pastedFiles(event: ClipboardEvent): File[] {
  return Array.from(event.clipboardData?.files ?? [])
}

export function useFileDrop(options: FileDropOptions) {
  const sound = useSound()
  const disabled = () => !!toValue(options.disabled)
  const wanted = (event: DragEvent) => !disabled() && (!toValue(options.filesOnly) || dragCarriesFiles(event))

  /*
   * Is a drag over the place?
   *
   * Answered by asking where the pointer is, not by counting enter/leave pairs.
   * The count is the usual trick and it does not balance: `dragenter` fires for
   * every child the pointer crosses and bubbles, while the matching `dragleave`
   * may not — one stuck increment and the place stays lit after the drag is
   * long gone, which is exactly what it did.
   */
  const pointerOver = ref(false)
  const over = computed(() => pointerOver.value || (!!toValue(options.dragOver) && !disabled()))

  /** For both dragenter and dragover. */
  function onDragOver(event: DragEvent) {
    if (!wanted(event)) return
    event.preventDefault()
    pointerOver.value = true
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy"
  }

  function onDragLeave(event: DragEvent) {
    // relatedTarget is where the pointer went. Still inside means the drag
    // merely crossed a child, and the highlight stays.
    const to = event.relatedTarget
    if (isNode(to) && (event.currentTarget as Node | null)?.contains(to)) return
    pointerOver.value = false
  }

  /** Ends the drag; hands back what was dropped when the place takes it. */
  function onDrop(event: DragEvent): DataTransfer | null {
    pointerOver.value = false
    const data = event.dataTransfer
    if (!data || !wanted(event)) return null
    event.preventDefault()
    return data
  }

  /** Sorts files into kept and refused, by `accept` and `maxBytes`, and bounds
   *  the kept to one without `multiple`: a folder dropped on a single-file
   *  place takes the first rather than refusing the lot. */
  function sort(list: FileList | Iterable<File> | null | undefined) {
    const kept: File[] = []
    const refused: FileRejection[] = []
    if (!list) return { kept, refused }
    const accept = toValue(options.accept)
    const maxBytes = toValue(options.maxBytes)
    for (const file of Array.from(list as Iterable<File>)) {
      if (!fileMatches(file, accept)) refused.push({ file, cause: "type" })
      else if (maxBytes && file.size > maxBytes) refused.push({ file, cause: "size" })
      else kept.push(file)
    }
    const multiple = toValue(options.multiple) ?? true
    return { kept: multiple ? kept : kept.slice(0, 1), refused }
  }

  /** Takes files from any route: refused ones are reported, kept ones handed on. */
  function take(list: FileList | Iterable<File> | null | undefined) {
    if (disabled() || !list) return
    const { kept, refused } = sort(list)
    // A file turned away is heard (the app shows why); taken files are the app's to answer for.
    if (refused.length) {
      sound.play(kept.length ? "warning" : "error")
      options.onRejected?.(refused)
    }
    if (kept.length) options.onFiles(kept)
  }

  return { over, onDragOver, onDragLeave, onDrop, sort, take, matches: (file: File) => fileMatches(file, toValue(options.accept)) }
}

export type UseFileDrop = ReturnType<typeof useFileDrop>
