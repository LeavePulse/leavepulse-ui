/**
 * Calls `done` each time web fonts finish loading in the window, and returns the way to stop.
 * WebKit says that loading has begun and never that it ended, so there the end is taken from `ready`.
 */
export function onFontsLoaded(win: Window, done: () => void): () => void {
  const { fonts } = win.document
  if (!fonts) return () => {}
  let on = true
  const wait = () => void fonts.ready.then(() => on && done())
  fonts.addEventListener("loading", wait)
  fonts.addEventListener("loadingdone", done)
  if (fonts.status === "loading") wait()
  return () => {
    on = false
    fonts.removeEventListener("loading", wait)
    fonts.removeEventListener("loadingdone", done)
  }
}
