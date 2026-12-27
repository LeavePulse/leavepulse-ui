import { watch } from "vue"
import { isElement, useView, viewDocument } from "./useView"

/**
 * Whether the app's own title bar is being pressed right now. For a layer whose
 * engine closes on an outside press before anyone can refuse it (vaul): the
 * close it asks for during that press is dropped.
 */
export function useWindowBarPress(open: () => boolean): () => boolean {
  const view = useView()
  let pressed = false
  if (typeof document === "undefined") return () => false
  watch(open, (on, _, onCleanup) => {
    if (!on) return
    const doc = viewDocument(view.value)
    // Touch reports the outside press with the click that follows.
    const onPress = (event: Event) => {
      if (!isElement(event.target) || !event.target.closest("[data-lp-window-bar]")) return
      pressed = true
      setTimeout(() => (pressed = false))
    }
    doc.addEventListener("pointerdown", onPress, true)
    doc.addEventListener("click", onPress, true)
    onCleanup(() => {
      doc.removeEventListener("pointerdown", onPress, true)
      doc.removeEventListener("click", onPress, true)
    })
  }, { immediate: true })
  return () => pressed
}
