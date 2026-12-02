import { defineAsyncComponent, getCurrentInstance, onMounted, ref, shallowRef, type Ref, type ShallowRef } from "vue"
import type { UseMenuItems } from "../components/menuItems"
import type { TableRowMenuResult } from "../components/tableRowMenu"
import type { UiOverrides } from "./useUi"
import type { ContextMenuPart } from "../components/LpContextMenu.vue"
import { fromTouch, menuPoint, openMenuAt, wantsNativeMenu, watchPresses } from "./menuRoot"
import { isNode, nodeWindow } from "./realm"

/*
 * A right-click menu that loads on the first right-click.
 *
 * Most pages hold many links, pagers and alerts and never right-click one, so
 * such a component carries only a contextmenu handler: the first right-click
 * (or Shift+F10, the menu key on the focused element) takes the event, loads
 * LazyMenu (the shared items and an LpContextMenu around a hidden anchor) and
 * opens it at the same point; later ones open it at once. Shift+right-click
 * still gets the browser's own menu, as on every kit menu.
 *
 *   const menu = useMenuHost(
 *     (event) => linkOf(event.target as Element),            // what was hit, or nothing: the browser's menu
 *     (items, hit) => joinMenus(items.anchorItems(hit.el), props.menuItems),
 *     { enabled: () => props.menu },
 *   )
 *   <a @contextmenu="menu.onContextMenu">…<LazyMenu v-if="menu.wanted.value" v-bind="menu.props" /></a>
 *
 * The items are built inside LazyMenu, so the shared builders (and the
 * clipboard and toast they use) load with it, not with the component.
 */

/** A component's menu for what was hit: the bare items, or the items with a heading. */
export type MenuBuild<T> = (items: UseMenuItems, hit: T) => TableRowMenuResult | null | undefined

/** The lazy half: the items in an LpContextMenu around a hidden anchor. */
export const LazyMenu = defineAsyncComponent(() => import("../components/LazyMenu.vue"))

export interface MenuOpenerOptions {
  /** Read on each right-click: false leaves it to the browser. */
  enabled?: (event: MouseEvent) => boolean
  /** Open on a long press of a finger or a pen too (default true). Off for a text field. */
  touch?: boolean
}

export interface MenuOpener {
  /** Mount the lazy menu: true from the first right-click on. */
  wanted: Ref<boolean>
  /** For the element the menu belongs to: `@contextmenu`. */
  onContextMenu: (event: MouseEvent) => void
  /** For the lazy menu: its anchor, once mounted. */
  onReady: (anchor: Element) => void
}

/** What a right-click does before the lazy menu exists, and after: shared by every lazily loaded menu. */
export function menuOpener(options: MenuOpenerOptions = {}): MenuOpener {
  const wanted = ref(false)
  let anchor: Element | null = null
  let pending: { x: number; y: number } | null = null

  function onContextMenu(event: MouseEvent) {
    if (event.target === anchor || event.defaultPrevented) return
    if (wantsNativeMenu(event) || (options.touch === false && fromTouch(event))) return
    if (options.enabled && !options.enabled(event)) return
    event.preventDefault()
    event.stopPropagation()
    const point = menuPoint(event)
    if (anchor?.isConnected) return openMenuAt(anchor, point)
    pending = point
    wanted.value = true
  }

  // A frame later: Vue skips a listener for an event stamped in the millisecond the listener was attached
  // (its guard against handlers added during a dispatch), so a right-click handed to the just-mounted anchor
  // reached only its capture handler, bubbled past the menu and nothing opened (one first click in two).
  function onReady(el: Element) {
    anchor = el
    const point = pending
    pending = null
    if (point) nodeWindow(el).requestAnimationFrame(() => el.isConnected && openMenuAt(el, point))
  }

  return { wanted, onContextMenu, onReady }
}

export interface MenuHostOptions extends Omit<MenuOpenerOptions, "enabled"> {
  /** The component's `menu` prop: false leaves every right-click to the browser. */
  enabled?: () => boolean
  /** Classes for the menu's parts (a panel that must stand above toasts). */
  ui?: UiOverrides<ContextMenuPart>
}

export interface MenuHost<T> extends MenuOpener {
  /** What the last right-click hit. */
  hit: ShallowRef<T | null>
  /** For LazyMenu: `v-bind`. */
  props: { build: (items: UseMenuItems) => TableRowMenuResult | null | undefined; touch: boolean; ui?: UiOverrides<ContextMenuPart>; onReady: (anchor: Element) => void }
}

/**
 * A lazily loaded right-click menu. `pick` names what the right-click hit (a
 * crumb, a toast, the component itself) or returns nothing to leave it to
 * the browser; `build` makes the items for it.
 */
export function useMenuHost<T>(
  pick: (event: MouseEvent) => T | null | undefined | false,
  build: MenuBuild<T>,
  options: MenuHostOptions = {},
): MenuHost<T> {
  const hit = shallowRef<T | null>(null) as ShallowRef<T | null>
  const opener = menuOpener({
    touch: options.touch,
    enabled: (event) => {
      if (options.enabled?.() === false) return false
      const found = pick(event)
      if (found == null || found === false) return false
      hit.value = found
      return true
    },
  })
  // The press watcher LpContextMenu installs, needed before the first menu mounts to tell a Shift+right-click.
  const instance = getCurrentInstance()
  onMounted(() => {
    const el: unknown = instance?.proxy?.$el
    watchPresses(isNode(el) ? nodeWindow(el) : typeof window === "undefined" ? null : window)
  })
  return {
    ...opener,
    hit,
    props: {
      build: (items) => (hit.value == null ? null : build(items, hit.value)),
      touch: options.touch !== false,
      ui: options.ui,
      onReady: opener.onReady,
    },
  }
}
