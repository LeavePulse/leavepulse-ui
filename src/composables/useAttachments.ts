import { computed, onBeforeUnmount, toValue, watch, type MaybeRefOrGetter, type Ref } from "vue"
import { pastedFiles, useFileDrop, type FileRejection } from "./useFileDrop"
import { useSound } from "../sound/useSound"

/*
 * Files attached to something being written: a message, a comment, a note.
 * LpChatComposer and LpTextarea's `attachments` are both built on it, so the
 * clip, a paste and a drop agree on what is taken and what is turned away.
 *
 *   const files = defineModel<File[]>("files", { default: () => [] })
 *   const att = useAttachments(files, { accept: () => props.accept, onRejected: (r) => emit("rejected", r) })
 *   <div @dragenter="att.onDragOver" @dragover="att.onDragOver" @dragleave="att.onDragLeave" @drop="att.onDrop">
 *     <textarea @paste="att.onPaste" />
 *     <button @click="att.pick()">Attach</button>
 *   </div>
 *
 * Every route goes through useFileDrop's check: a file outside `accept` or over
 * `maxBytes` is reported to `onRejected` and not attached, and so is a file
 * that finds no room left under `maxFiles` (cause "count"). A file already
 * attached (same name, size and modification time) is not attached twice.
 *
 * `maxFiles` is live. Raised, more fit at once. Lowered under the files
 * already attached, none of them is dropped behind the writer's back: they
 * stay, the ones past the limit (the last attached) are `over` (a host marks
 * their chips), `onOverLimit` says so, and nothing more is taken until enough
 * are removed. Whether a message with them may go is the host's call (the
 * chat composer holds its send button).
 */

export interface AttachmentsOptions {
  /** Same syntax as an input's: "image/*", ".pdf,.txt". Empty takes anything. */
  accept?: MaybeRefOrGetter<string | undefined>
  /** Largest file attached, in bytes; bigger ones are rejected. */
  maxBytes?: MaybeRefOrGetter<number | undefined>
  /** How many files may be attached at once. Default 10. */
  maxFiles?: MaybeRefOrGetter<number | undefined>
  /** Whether attaching is possible now (off while the host is disabled). Default true. */
  enabled?: () => boolean
  onRejected?: (rejected: FileRejection[]) => void
  /**
   * More files are attached than `maxFiles` allows now (it was lowered, or the
   * files were set from outside): `n` over `limit`. Called when that number grows.
   */
  onOverLimit?: (n: number, limit: number) => void
  /**
   * The files just attached, by any route, after the check. A host that
   * places each file somewhere (the editor sets a chip at the caret) does it here.
   */
  onAdd?: (added: File[]) => void
}

/** What tells one attached file from another: name, size and modification time. */
export const attachmentKey = (file: File) => `${file.name}:${file.size}:${file.lastModified}`
const sameFile = (a: File, b: File) => attachmentKey(a) === attachmentKey(b)

export function useAttachments(files: Ref<File[]>, options: AttachmentsOptions = {}) {
  const sound = useSound()
  const enabled = () => options.enabled?.() ?? true
  const maxFiles = () => Math.max(0, toValue(options.maxFiles) ?? 10)
  const limit = computed(maxFiles)
  const full = computed(() => files.value.length >= limit.value)
  /** The files past `maxFiles` (it was lowered under them): the last attached. */
  const over = computed(() => files.value.slice(limit.value))

  watch(
    () => over.value.length,
    (n, was) => {
      if (n > was) options.onOverLimit?.(n, limit.value)
    },
  )

  /** Attaches files that passed the check, up to `maxFiles`, skipping ones already there; the rest are refused. */
  function add(list: Iterable<File>) {
    if (!enabled()) return
    const room = Math.max(0, maxFiles() - files.value.length)
    const fresh = [...list].filter((f) => !files.value.some((g) => sameFile(f, g)))
    if (!fresh.length) return
    const added = fresh.slice(0, room)
    const refused = fresh.slice(room)
    if (added.length) {
      files.value = [...files.value, ...added]
      options.onAdd?.(added)
    }
    if (refused.length) {
      sound.play(added.length ? "warning" : "error")
      options.onRejected?.(refused.map((file) => ({ file, cause: "count" as const })))
    }
  }

  function remove(file: File) {
    files.value = files.value.filter((f) => f !== file)
  }
  /* An edited copy takes the original's place in the list (a crop, a turn). */
  function replace(file: File, next: File) {
    files.value = files.value.map((f) => (f === file ? next : f))
  }

  const drop = useFileDrop({
    accept: options.accept,
    maxBytes: options.maxBytes,
    disabled: () => !enabled(),
    // Text dragged over is the field's to take, not an attachment.
    filesOnly: true,
    onFiles: add,
    onRejected: options.onRejected,
  })

  /** For the change event of a file input the host draws itself. */
  function onPick(event: Event) {
    const input = event.target as HTMLInputElement
    drop.take(input.files)
    input.value = ""
  }

  /*
   * Opens the file picker. The input is made on the spot and never placed in
   * the page, so a host needs nothing in its template for it; `near` picks the
   * window to make it in when the host lives in another one (an LpFrame).
   */
  function pick(near?: Node | null) {
    if (!enabled() || full.value) return
    const doc = (near && (near.nodeType === 9 ? (near as Document) : near.ownerDocument)) || (typeof document === "undefined" ? null : document)
    if (!doc) return
    const input = doc.createElement("input")
    input.type = "file"
    input.multiple = maxFiles() > 1
    const accept = toValue(options.accept)
    if (accept) input.accept = accept
    input.addEventListener("change", onPick)
    input.click()
  }

  function onPaste(event: ClipboardEvent) {
    const pasted = pastedFiles(event)
    if (!pasted.length || !enabled()) return
    drop.take(pasted)
    // A cell copied from a spreadsheet comes as text and a picture of it: the
    // text still pastes; only a paste that is nothing but files is taken whole.
    if (!event.clipboardData?.getData("text/plain")) event.preventDefault()
  }

  function onDrop(event: DragEvent) {
    drop.take(drop.onDrop(event)?.files)
  }

  /* Thumbnails for images, released when their file goes and when the host does. */
  const previews = new Map<File, string>()
  function preview(file: File): string | undefined {
    if (!file.type.startsWith("image/") || typeof URL === "undefined" || !URL.createObjectURL) return undefined
    let url = previews.get(file)
    if (!url) {
      url = URL.createObjectURL(file)
      previews.set(file, url)
    }
    return url
  }
  // A file taken away is let go a moment later, not at once: a chip that
  // fades out (or an undo that brings it straight back) still shows its picture.
  const LINGER = 2000
  watch(files, (now) => {
    for (const [file, url] of previews) {
      if (!now.includes(file)) {
        previews.delete(file)
        setTimeout(() => URL.revokeObjectURL(url), LINGER)
      }
    }
  })
  onBeforeUnmount(() => {
    previews.forEach((url) => URL.revokeObjectURL(url))
    previews.clear()
  })

  return {
    add,
    remove,
    replace,
    pick,
    onPick,
    onPaste,
    onDragOver: drop.onDragOver,
    onDragLeave: drop.onDragLeave,
    onDrop,
    /** Files are being dragged over the place. */
    dragging: drop.over,
    /** No room for another file. */
    full,
    /** `maxFiles` as it is now. */
    limit,
    /** The files past `maxFiles`, kept but marked (see above). */
    over,
    preview,
    /** Runs files through the check by hand, as a drop would. */
    take: drop.take,
  }
}

export type UseAttachments = ReturnType<typeof useAttachments>
