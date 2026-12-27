import { onBeforeUnmount, onMounted, ref, type Ref } from "vue"

/**
 * The direction the page around `el` is written in, from the nearest `dir`,
 * and again when the page's own changes with its language. reka's parts write
 * `dir="ltr"` on themselves unless they are told, which turned a right-to-left
 * page back inside each of them. `undefined` leaves reka to its own provider.
 */
export function usePageDirection(el: () => HTMLElement | null | undefined): Ref<"ltr" | "rtl" | undefined> {
  const direction = ref<"ltr" | "rtl">()
  let watching: MutationObserver | undefined
  onMounted(() => {
    const node = el()
    const win = node?.ownerDocument.defaultView
    if (!node || !win) return
    const read = () => {
      const near = node.parentElement?.closest<HTMLElement>('[dir="rtl" i], [dir="ltr" i]')
      direction.value = near ? (near.dir as "ltr" | "rtl") : undefined
    }
    read()
    watching = new win.MutationObserver(read)
    watching.observe(node.ownerDocument.documentElement, { attributes: true, attributeFilter: ["dir"] })
  })
  onBeforeUnmount(() => watching?.disconnect())
  return direction
}
