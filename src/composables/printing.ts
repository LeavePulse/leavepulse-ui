/*
 * A page on its way to paper. Printing lays the page out once, at once: an
 * entrance still waiting to be scrolled to prints as nothing, and one started
 * for the print is caught on its first frame. So what waits arrives
 * (useReveal), and what would move lands (prefersReducedMotion is true).
 *
 * `beforeprint` covers the browser's own dialog, the media query a page
 * rendered to PDF by a tool.
 */
interface PrintWatch {
  on: boolean
  waiting: Set<() => void>
}
const watches = new WeakMap<Window, PrintWatch>()

function watchPrint(win: Window): PrintWatch {
  const known = watches.get(win)
  if (known) return known
  const state: PrintWatch = { on: false, waiting: new Set() }
  watches.set(win, state)
  const begin = () => {
    state.on = true
    for (const run of [...state.waiting]) run()
  }
  const end = () => (state.on = false)
  win.addEventListener("beforeprint", begin)
  win.addEventListener("afterprint", end)
  win.matchMedia?.("print").addEventListener?.("change", (event) => (event.matches ? begin() : end()))
  return state
}

/** Whether the window is being printed; false until something asked to hear of it (`onPrint`). */
export const isPrinting = (win: Window | undefined): boolean => (win ? (watches.get(win)?.on ?? false) : false)

/** Calls `run` as the window is about to be printed. Returns the way to stop. */
export function onPrint(win: Window, run: () => void): () => void {
  const { waiting } = watchPrint(win)
  waiting.add(run)
  return () => waiting.delete(run)
}
