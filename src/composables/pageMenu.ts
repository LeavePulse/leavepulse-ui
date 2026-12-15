import { onScopeDispose, shallowRef, toValue, watch, type MaybeRefOrGetter, type ShallowRef } from "vue"
import type { ContextMenuItemDef } from "../components/LpContextMenu.vue"
import { menuOpener, type MenuOpener } from "./menuHost"
import { fromTouch, setNativeMenuPolicy, wantsNativeMenu, watchPresses, type NativeMenuPolicy } from "./menuRoot"
import { isElement } from "./realm"

/*
 * The app's own right-click menu for the page itself: what a right-click gets
 * where nothing else has a menu (plain text, an empty area, a raw link or
 * picture), so an app that turns the browser's menu off still answers every
 * right-click. A text field without a kit menu gets the field menu, a link
 * Open / Open in new tab / Copy link, a picture its own, selected text Copy,
 * and a bare spot Back, Forward, Reload and Copy page link; the app's items
 * come last.
 *
 * It listens on the window, after everything else: a kit menu answers its
 * right-click at its trigger and stops it there, so what reaches the window
 * is what nothing took.
 */

/** Wording of the page menu, scope "pageMenu". Copy, links and the field menu take scope "menu". */
export const PAGE_MENU_LABELS = {
  back: "Back",
  forward: "Forward",
  reload: "Reload",
  copyPageLink: "Copy page link",
  openImage: "Open image in new tab",
  copyImageAddress: "Copy image address",
  saveImage: "Save image",
}

export type PageMenuLabels = typeof PAGE_MENU_LABELS

/** What a right-click on the page hit, for the page menu and the app's items. */
export interface PageMenuContext {
  /** The element under the pointer. */
  target: Element | null
  /** The link at or around it. */
  link: { href: string; el: HTMLElement } | null
  /** The picture at it. */
  image: HTMLImageElement | null
  /** A text field without a kit menu of its own. */
  field: HTMLInputElement | HTMLTextAreaElement | null
  /** Text selected on the page (outside a field). */
  selection: string
}

/** The app's items for the page menu: the same list every time, or a function of what was hit. */
export type PageMenuItems = readonly ContextMenuItemDef[] | ((context: PageMenuContext) => readonly ContextMenuItemDef[] | null | undefined)

export interface PageMenuOptions {
  /** See `NativeMenuPolicy`. "allow" installs nothing. */
  policy: MaybeRefOrGetter<NativeMenuPolicy>
  /** The window to watch. Default: the current one. */
  view?: MaybeRefOrGetter<Window | null | undefined>
}

export interface PageMenu extends MenuOpener {
  /** What the last right-click hit. */
  context: ShallowRef<PageMenuContext | null>
}

const TEXT_INPUTS = new Set(["text", "search", "url", "tel", "password", "email", "number", ""])

/** A text field the browser would offer Cut and Paste in. */
function textField(el: Element | null): HTMLInputElement | HTMLTextAreaElement | null {
  if (!el) return null
  if (el.tagName === "TEXTAREA") return el as HTMLTextAreaElement
  if (el.tagName === "INPUT" && TEXT_INPUTS.has((el as HTMLInputElement).getAttribute("type") ?? "")) return el as HTMLInputElement
  return null
}

/** What a right-click at `target` hit: a field, a link, a picture, a selection, or a bare spot. */
export function pageMenuContext(target: Element | null): PageMenuContext {
  const doc = target?.ownerDocument
  const field = textField(target)
  const a = target?.closest?.("a[href]") as HTMLAnchorElement | null | undefined
  const image = target?.tagName === "IMG" ? (target as HTMLImageElement) : null
  const selection = field ? "" : (doc?.defaultView?.getSelection()?.toString() ?? "")
  return { target, link: a?.href ? { href: a.href, el: a } : null, image: image?.currentSrc || image?.src ? image : null, field, selection }
}

/*
 * Inside an open kit menu or an element that asked for the browser's menu,
 * the page menu stays out of it.
 */
const STEP_ASIDE = "[data-lp-context-menu-panel], [data-lp-native-menu]"

const OPEN_MENU = "[data-lp-context-menu-panel], [role='menu'][data-state='open']"

/*
 * A right-click while another menu is open: the menu library makes the page
 * `pointer-events: none` for as long as its menu is up, so the click lands on
 * the root element instead of the row under the pointer, and the page menu
 * would open in place of that row's own. The element under the pointer is
 * found with the page briefly hit-testable again, and the click is handed to
 * it once the open menu has closed, as a desktop does.
 */
function passOn(event: MouseEvent, target: Element): boolean {
  const doc = target.ownerDocument
  if (target !== doc.documentElement && target !== doc.body) return false
  if (!doc.querySelector(OPEN_MENU)) return false
  const body = doc.body
  const before = body.style.pointerEvents
  body.style.pointerEvents = "auto"
  const real = doc.elementFromPoint(event.clientX, event.clientY)
  body.style.pointerEvents = before
  if (!real || real === doc.documentElement || real === body || real.closest(OPEN_MENU)) return false
  event.preventDefault()
  const view = doc.defaultView ?? window
  const init: MouseEventInit = {
    bubbles: true, cancelable: true, composed: true, button: 2, buttons: 2,
    clientX: event.clientX, clientY: event.clientY, screenX: event.screenX, screenY: event.screenY,
    ctrlKey: event.ctrlKey, shiftKey: event.shiftKey, altKey: event.altKey, metaKey: event.metaKey,
  }
  let frames = 0
  const handOver = () => {
    if (doc.querySelector(OPEN_MENU) && frames++ < 20) return view.requestAnimationFrame(handOver)
    if (real.isConnected) real.dispatchEvent(new view.MouseEvent("contextmenu", init))
  }
  view.requestAnimationFrame(handOver)
  return true
}

/**
 * Installs the policy on the window and answers the right-clicks nothing else
 * took. `opener.wanted` mounts the lazy menu; `context` says what was hit.
 */
export function usePageMenu(options: PageMenuOptions): PageMenu {
  const context = shallowRef<PageMenuContext | null>(null)
  const opener = menuOpener({
    enabled: (event) => {
      const target = isElement(event.target) ? event.target : null
      const hit = pageMenuContext(target)
      // A long press on text selects it, and the phone's own menu is the one for that; a link or a picture has none worth keeping.
      if (fromTouch(event) && !hit.link && !hit.image) return false
      context.value = hit
      return true
    },
  })

  function onContextMenu(event: MouseEvent) {
    const policy = toValue(options.policy)
    if (policy === "allow" || event.defaultPrevented) return
    const target = isElement(event.target) ? event.target : null
    if (target && passOn(event, target)) return
    if (target?.closest(STEP_ASIDE)) {
      if (policy === "off" && !target.closest("[data-lp-native-menu]")) event.preventDefault()
      return
    }
    if (wantsNativeMenu(event)) return
    opener.onContextMenu(event)
    if (policy === "off" && !event.defaultPrevented && !fromTouch(event)) event.preventDefault()
  }

  let bound: Window | null = null
  function bind(view: Window | null) {
    if (bound === view) return
    if (bound) {
      bound.removeEventListener("contextmenu", onContextMenu)
      setNativeMenuPolicy(bound, "allow")
    }
    bound = view
    if (!view) return
    watchPresses(view)
    view.addEventListener("contextmenu", onContextMenu)
  }

  if (typeof window !== "undefined") {
    watch(
      () => [toValue(options.view) ?? window, toValue(options.policy)] as const,
      ([view, policy]) => {
        bind(policy === "allow" ? null : view)
        setNativeMenuPolicy(view, policy)
      },
      { immediate: true },
    )
    onScopeDispose(() => {
      const view = bound
      bind(null)
      setNativeMenuPolicy(view, "allow")
    })
  }

  return { ...opener, context }
}

export type { NativeMenuPolicy }

/** Whether the app runs inside another page's frame (a Discord activity, an embed): where "off" is the policy to pick. */
export function isEmbedded(view: Window | null | undefined = typeof window === "undefined" ? null : window): boolean {
  if (!view) return false
  try {
    return view.self !== view.top
  } catch {
    return true
  }
}

export function pageMenuExtras(items: PageMenuItems | null | undefined, context: PageMenuContext): readonly ContextMenuItemDef[] {
  if (!items) return []
  return (typeof items === "function" ? items(context) : items) ?? []
}

export function navCan(view: Window, direction: "back" | "forward"): boolean {
  const navigation = (view as Window & { navigation?: { canGoBack?: boolean; canGoForward?: boolean } }).navigation
  if (navigation && typeof navigation.canGoBack === "boolean") return direction === "back" ? navigation.canGoBack : !!navigation.canGoForward
  return direction === "back" ? view.history.length > 1 : true
}
