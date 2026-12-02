import { computed, defineAsyncComponent, getCurrentInstance, nextTick, onMounted, ref, shallowRef, triggerRef, type ComputedRef, type Ref, type ShallowRef } from "vue"
import type { ContextMenuItemDef } from "../components/LpContextMenu.vue"
import type { UseMenuItems } from "../components/menuItems"
import { joinMenus } from "../components/menuText"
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
/* How long a lazy menu may take to arrive before it counts as lost. */
const STUCK_MS = 2000

export function menuOpener(options: MenuOpenerOptions = {}): MenuOpener {
  const wanted = ref(false)
  let anchor: Element | null = null
  let pending: { x: number; y: number } | null = null

  let askedAt = 0

  function onContextMenu(event: MouseEvent) {
    if (event.target === anchor || event.defaultPrevented) return
    if (wantsNativeMenu(event) || (options.touch === false && fromTouch(event))) return
    if (options.enabled && !options.enabled(event)) return
    const point = menuPoint(event)
    if (anchor?.isConnected) {
      event.preventDefault()
      event.stopPropagation()
      return openMenuAt(anchor, point)
    }
    /*
     * Asked for a while and still no menu: its chunk never came (the dev server
     * was down, a new deploy replaced it, the network dropped), and the lazy
     * part sits in its error state for good. Swallowing the click again left
     * the field with no menu at all, not even the browser's. From now on, until
     * it arrives, a right-click gets the browser's own, and mounts the part
     * afresh to fetch it again (a browser that remembers the failed import
     * keeps refusing it until the page reloads; the browser's menu is still there).
     */
    if (wanted.value && Date.now() - askedAt > STUCK_MS) {
      anchor = null
      pending = null
      wanted.value = false
      void nextTick(() => (wanted.value = true))
      return
    }
    event.preventDefault()
    event.stopPropagation()
    pending = point
    if (!wanted.value) askedAt = Date.now()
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

/**
 * The element a right-click landed on, for a `pick` that wants it: a day, an
 * option, a row. With `defer`, nothing when it sits inside another menu's
 * target (a checkbox in a checkbox group, a switch in a table row), which
 * keeps the right-click for that menu.
 */
export function menuTarget(event: MouseEvent, defer = false): Element | null {
  const el = isNode(event.target) && event.target.nodeType === 1 ? (event.target as Element) : null
  if (defer && el?.parentElement?.closest("[data-lp-context-menu], [data-lp-context-row]")) return null
  return el
}

/**
 * For `@pointerdown.capture` on a control a press drags (a slider's track, an
 * image editor's canvas): the right button opens the menu instead of moving it.
 */
export function keepRightPress(event: PointerEvent): void {
  if (event.button === 2) event.stopPropagation()
}

/**
 * The marks of a menu around an element: an LpContextMenu trigger, a table
 * row with a menu, a component with its own lazy menu (`data-lp-menu-host`).
 */
export const MENU_AROUND = "[data-lp-context-menu],[data-lp-context-row],[data-lp-menu-host]"

/**
 * The focus ring of a reading that became a Tab stop because it has a menu of
 * the app's: written out whole, so the app's Tailwind sees it.
 */
export const MENU_FOCUS_RING = "outline-none focus-visible:ring-2 focus-visible:ring-ring"

export interface MenuHostOptions extends Omit<MenuOpenerOptions, "enabled"> {
  /** The component's `menu` prop: false leaves every right-click to the browser. */
  enabled?: () => boolean
  /**
   * Step aside for a menu around this one (see MENU_AROUND): a badge or a
   * timestamp in a table row leaves the right-click to the row's menu, which
   * copies the cell too. Read on every right-click.
   */
  yields?: () => boolean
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
      if (options.yields?.() && (event.currentTarget as Element | null)?.parentElement?.closest(MENU_AROUND)) return false
      const found = pick(event)
      if (found == null || found === false) return false
      hit.value = found
      // The same hit again (the same line, the whole component) still builds anew: the items read the moment.
      triggerRef(hit)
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

export interface ReadingMenuOptions<C> {
  /** The component's `menu` prop. */
  menu: () => boolean
  /** The component's `menuItems` prop: the app's actions, below the built-ins. */
  menuItems: () => ContextMenuItemDef[] | undefined
  /** The built-in items, built when the menu opens. */
  items: (items: UseMenuItems, context: C) => ContextMenuItemDef[]
  /** A heading naming the thing. */
  title?: () => string | undefined
  /** What the right-click is about, read off the event; `false` lets the browser have it. */
  context?: (event: MouseEvent) => C | false
  /** A reading the app acts on (a Stop it handles) is a Tab stop even without `menuItems`. */
  focusable?: () => boolean
  /**
   * Step aside for a menu around it while it has no items of the app's.
   * Default true, for what sits in table cells (a badge, a timestamp); a
   * list or a tile that is the thing itself passes false.
   */
  yields?: boolean
}

export interface ReadingMenu<C> {
  host: MenuHost<{ context: C }>
  /** For the root: a Tab stop only with items of the app's. */
  tabindex: ComputedRef<0 | undefined>
  /** For the root's `data-lp-menu-host`: readings inside step aside for this one. */
  mark: ComputedRef<"" | undefined>
  /** For the root's class: the focus ring, when it is a stop. */
  ring: ComputedRef<string>
}

/**
 * The menu of a reading — a badge, a gauge, a countdown: built-in copies,
 * then the app's `menuItems`, on useMenuHost. The rule every reading follows:
 *
 * - right-click (and a long press) opens it, unless `menu` is false;
 * - inside a row or a card with a menu of its own it steps aside (see
 *   `yields`), unless the app gave it items: a copy of one figure is less
 *   than the actions of the thing it sits in, and that menu copies it too;
 * - it is a Tab stop only when the app gave it items (or an action it
 *   handles): a page of figures is not a page of stops. Focused, Shift+F10
 *   and the menu key open the menu.
 *
 *   const { host, tabindex, mark, ring } = useReadingMenu({ menu: () => props.menu, menuItems: () => props.menuItems, items: (b) => [b.copyItem(text.value)] })
 *   <div :tabindex="tabindex" :data-lp-menu-host="mark" :class="[rootClass, ring]" @contextmenu="host.onContextMenu">
 *     …<LazyMenu v-if="host.wanted.value" v-bind="host.props" />
 *   </div>
 */
export function useReadingMenu<C = undefined>(options: ReadingMenuOptions<C>): ReadingMenu<C> {
  const own = () => !!options.menuItems()?.length || !!options.focusable?.()
  const host = useMenuHost<{ context: C }>(
    (event) => {
      const context = options.context ? options.context(event) : (undefined as C)
      return context === false ? false : { context }
    },
    (b, hit) => ({ title: options.title?.(), items: joinMenus(options.items(b, hit.context), options.menuItems()) }),
    { enabled: options.menu, yields: () => options.yields !== false && !own() },
  )
  const stop = computed(() => options.menu() && own())
  return {
    host,
    tabindex: computed(() => (stop.value ? 0 : undefined)),
    mark: computed(() => (options.menu() ? "" : undefined)),
    ring: computed(() => (stop.value ? MENU_FOCUS_RING : "")),
  }
}
