import { defineAsyncComponent, ref, toValue, watch, type MaybeRefOrGetter } from "vue"
import { fromTouch, menuPoint, openMenuAt, wantsNativeMenu, watchPresses } from "./menuRoot"
import { nodeWindow } from "./realm"
import type { FieldMenuOptions } from "./useFieldMenu"

/*
 * A text field's right-click menu, loaded on the first right-click.
 *
 * Every field has the menu (useFieldMenu), and most pages have many fields
 * and never right-click one. So a field carries only this: a contextmenu
 * handler on its box. The first right-click (or Shift+F10, the menu key)
 * takes the event, loads FieldMenu (the items and an LpContextMenu around a
 * hidden anchor) and opens it at the same point; later ones open it at once.
 * Shift+right-click and a long press of a finger still get the browser's own
 * menu, as on every kit menu.
 *
 *   const host = useFieldMenuHost(inputEl, { enabled: () => props.menu, history })
 *   <div @contextmenu="host.onContextMenu">…<input ref="inputEl" /></div>
 *   <FieldMenu v-if="host.wanted.value" v-bind="host.props" />
 */

type Field = HTMLInputElement | HTMLTextAreaElement

/** The lazy half: useFieldMenu's items in an LpContextMenu around a hidden anchor. */
export const FieldMenu = defineAsyncComponent(() => import("../components/FieldMenu.vue"))

export function useFieldMenuHost(target: MaybeRefOrGetter<Field | null | undefined>, options: FieldMenuOptions) {
  const wanted = ref(false)
  let anchor: Element | null = null
  let pending: { x: number; y: number } | null = null

  // The press watcher LpContextMenu installs, needed before the first menu mounts to tell a Shift+right-click.
  watch(
    () => toValue(target),
    (el) => el && watchPresses(nodeWindow(el)),
    { immediate: true, flush: "post" },
  )

  function onContextMenu(event: MouseEvent) {
    if (options.enabled?.() === false || event.target === anchor) return
    if (wantsNativeMenu(event) || fromTouch(event)) return
    event.preventDefault()
    event.stopPropagation()
    const point = menuPoint(event)
    if (anchor?.isConnected) return openMenuAt(anchor, point)
    pending = point
    wanted.value = true
  }

  function onReady(el: Element) {
    anchor = el
    if (pending) openMenuAt(el, pending)
    pending = null
  }

  return {
    /** Mount FieldMenu: true from the first right-click on. */
    wanted,
    /** For the field's box: `@contextmenu`. */
    onContextMenu,
    /** For FieldMenu: `v-bind`. */
    props: { target: () => toValue(target) ?? null, options, onReady },
  }
}
