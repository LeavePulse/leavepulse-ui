/*
 * One way in and out for every window the kit centres on the screen: LpModal
 * (and the confirm dialog, LpShortcutsDialog and anything else on it) and
 * LpCommandPalette; the scrim behind every window, LpDrawer's and LpLightbox's
 * included. The motion lives in CSS (`.lp-dialog-motion`, `.lp-scrim-motion`
 * in utilities.css), keyed off reka's `data-state`, so a window only names the
 * class and every window rises, fades and leaves the same way. Under
 * prefers-reduced-motion the travel goes and a plain fade stays. Drawers slide
 * on vaul's keyframes and popovers drift on `POPOVER_PANEL`: each of those
 * kinds has one motion of its own.
 */

/** The centred window's panel: rises in, drops out. */
export const DIALOG_MOTION = "lp-dialog-motion"
/** The scrim behind any window: fades with it. */
export const SCRIM_MOTION = "lp-scrim-motion"

const GHOST_ATTR = "data-lp-exit-ghost"
const LEFT_ATTR = "data-lp-exit-source"

function copyLiveState(from: HTMLElement, to: HTMLElement) {
  const sources = from.querySelectorAll<HTMLElement>("input, textarea, select, canvas")
  const copies = to.querySelectorAll<HTMLElement>("input, textarea, select, canvas")
  sources.forEach((source, i) => {
    const copy = copies[i]
    if (!copy) return
    if (source.tagName === "CANVAS") {
      const canvas = source as HTMLCanvasElement
      try {
        ;(copy as HTMLCanvasElement).getContext("2d")?.drawImage(canvas, 0, 0)
      } catch {
        // A tainted or zero-sized canvas leaves the copy blank for the exit's few frames.
      }
      return
    }
    ;(copy as HTMLInputElement).value = (source as HTMLInputElement).value
  })
}

/**
 * The window leaves as one piece, whatever the app does to its content.
 *
 * An app commonly clears the data a window shows in the same tick it closes
 * it (`@update:open="v => { if (!v) task = null }"`): the title went empty,
 * the header unmounted, the body emptied, and for the length of the exit only
 * the footer was left on screen, a lone strip with its buttons. A frozen copy
 * of the window as it was takes its place for the exit and runs the same
 * closing animation (the motion is CSS keyed off `data-state`, so the copy
 * picks it up), while the live element finishes leaving unseen.
 *
 * Call it synchronously as `open` turns false, before the next render patches
 * the DOM. Returns a function that drops the copy at once (the window is
 * reopened before the exit ends).
 */
export function leaveAsOne(el: HTMLElement | null | undefined): () => void {
  if (!el || !el.isConnected || el.hasAttribute(LEFT_ATTR)) return () => {}
  const rect = el.getBoundingClientRect()
  if (!rect.width || !rect.height) return () => {}
  const ghost = el.cloneNode(true) as HTMLElement
  copyLiveState(el, ghost)
  for (const node of [ghost, ...ghost.querySelectorAll("[id]")]) node.removeAttribute("id")
  ghost.setAttribute(GHOST_ATTR, "")
  ghost.setAttribute("aria-hidden", "true")
  ghost.setAttribute("inert", "")
  ghost.setAttribute("data-state", "closed")
  ghost.removeAttribute("tabindex")
  Object.assign(ghost.style, {
    position: "fixed",
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    right: "auto",
    bottom: "auto",
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: "0",
    translate: "none",
    transform: "none",
    maxWidth: "none",
    maxHeight: "none",
    pointerEvents: "none",
  })
  el.insertAdjacentElement("afterend", ghost)
  el.setAttribute(LEFT_ATTR, "")

  // The live element stays hidden after the copy is gone: it finishes its own
  // exit a frame later and must not reappear, emptied, for that frame.
  const drop = () => ghost.remove()
  const running = ghost.getAnimations()
  if (running.length) {
    void Promise.all(running.map((a) => a.finished)).then(drop, drop)
    // A tab in the background holds animations; the copy never outlives a second.
    setTimeout(drop, 1000)
  } else {
    drop()
  }
  return () => {
    drop()
    el.removeAttribute(LEFT_ATTR)
  }
}
