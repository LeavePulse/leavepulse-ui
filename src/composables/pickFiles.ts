/*
 * The browser's file picker, opened from anywhere: a menu item ("Import
 * .docx"), a toolbar button, a command. The input is made on the spot, kept
 * out of sight for as long as the dialog is open and removed after, so the
 * caller keeps nothing in its template for it.
 *
 *   const [file] = await pickFiles({ accept: ".docx" })
 *   if (file) importDocument(file)
 *
 * Call it from the press itself (a click or key handler): browsers open the
 * dialog only for a person's gesture. It resolves with the chosen files, or
 * an empty list when the dialog is dismissed. useAttachments' `pick`, the
 * chat composer's clip and the rich editor's image button open it this way.
 */

export interface PickFilesOptions {
  /** Same syntax as an input's: "image/*", ".pdf,.txt". Empty takes anything. */
  accept?: string
  /** More than one file at once. */
  multiple?: boolean
  /** A whole folder (its files, with `webkitRelativePath`) instead of files. */
  directory?: boolean
  /** On a phone, straight to the camera or microphone: "user" (front) or "environment" (back). */
  capture?: "user" | "environment"
  /** A node in the window to open the picker from, when the caller lives in another one (an LpFrame). */
  near?: Node | null
}

/* Some engines say nothing when the dialog is dismissed; focus coming back to the window with no change means that. */
const FOCUS_SETTLE_MS = 400

/** Opens the file picker; resolves with the chosen files, or `[]` when it was dismissed. */
export function pickFiles(options: PickFilesOptions = {}): Promise<File[]> {
  const near = options.near
  const doc = (near && (near.nodeType === 9 ? (near as Document) : near.ownerDocument)) || (typeof document === "undefined" ? null : document)
  if (!doc?.body) return Promise.resolve([])
  const view = doc.defaultView ?? window
  const input = doc.createElement("input")
  input.type = "file"
  input.multiple = !!options.multiple
  if (options.accept) input.accept = options.accept
  if (options.directory) input.setAttribute("webkitdirectory", "")
  if (options.capture) input.setAttribute("capture", options.capture)
  input.tabIndex = -1
  input.setAttribute("aria-hidden", "true")
  input.setAttribute("data-lp-file-picker", "")
  Object.assign(input.style, { position: "fixed", width: "1px", height: "1px", opacity: "0", pointerEvents: "none", left: "-100px", top: "0" })
  return new Promise<File[]>((resolve) => {
    let done = false
    let focusTimer: ReturnType<typeof setTimeout> | undefined
    const finish = (files: File[]) => {
      if (done) return
      done = true
      clearTimeout(focusTimer)
      view.removeEventListener("focus", onFocus)
      input.remove()
      resolve(files)
    }
    const onFocus = () => {
      clearTimeout(focusTimer)
      focusTimer = setTimeout(() => finish([...(input.files ?? [])]), FOCUS_SETTLE_MS)
    }
    input.addEventListener("change", () => finish([...(input.files ?? [])]))
    input.addEventListener("cancel", () => finish([]))
    doc.body.append(input)
    input.click()
    // Added after the click: the window loses focus to the dialog only once it opens.
    setTimeout(() => view.addEventListener("focus", onFocus), 0)
  })
}
