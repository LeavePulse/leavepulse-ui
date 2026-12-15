import { nodeWindow } from "./realm"

/*
 * A component that keeps one element at its root (so a Transition, v-show and
 * $el work on it) carries its LpContextMenu inside that root, on a
 * `display: contents` wrapper. A right-click on the root's own box (its
 * padding, the gap between its children) lands on the root, not inside the
 * wrapper: this hands it on to the wrapper's first element, at the same point,
 * so the menu opens wherever the component is.
 *
 *   <div v-bind="rest" :class="rootClass" @contextmenu="forwardContextMenu">
 *     <LpContextMenu :items="menu"><div class="contents">…</div></LpContextMenu>
 *   </div>
 */
export function forwardContextMenu(event: MouseEvent): void {
  if (event.target !== event.currentTarget || wantsNativeMenu(event)) return
  const root = event.currentTarget as HTMLElement
  const trigger =
    root.querySelector<HTMLElement>(":scope > .contents, :scope > [data-lp-context-menu]") ?? (root.firstElementChild as HTMLElement | null)
  if (!trigger) return
  event.preventDefault()
  const view = nodeWindow(root)
  // From the keyboard (Shift+F10, the menu key) there is no pointer: the menu opens at the element's corner.
  const keyboard = event.clientX === 0 && event.clientY === 0
  const box = root.getBoundingClientRect()
  const x = keyboard ? box.left + Math.min(24, box.width / 2) : event.clientX
  const y = keyboard ? box.top + Math.min(24, box.height / 2) : event.clientY
  trigger.dispatchEvent(new view.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 }))
}

/**
 * Hands a right-click (or Shift+F10, the menu key) on one element to the menu
 * trigger beside it: a drag grip that must stay outside the menu's trigger,
 * so the trigger's own pointer handling does not take its drag.
 */
export function relayContextMenu(event: MouseEvent, trigger: Element | null | undefined): void {
  if (!trigger || wantsNativeMenu(event)) return
  event.preventDefault()
  event.stopPropagation()
  openMenuAt(trigger, menuPoint(event))
}

/**
 * Where a menu asked for by `event` opens: at the pointer, or for the
 * keyboard (Shift+F10, the menu key: no pointer) under the element it was
 * asked on. Read while the event is being handled, for a menu opened later.
 */
export function menuPoint(event: MouseEvent): { x: number; y: number } {
  if (event.clientX !== 0 || event.clientY !== 0) return { x: event.clientX, y: event.clientY }
  const box = (event.currentTarget as Element).getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.bottom }
}

/**
 * Runs `fn` once the right-click menu has closed and handed focus back: for an
 * item that opens something taking focus itself (a popover with a field), which
 * the menu's focus return would otherwise pull focus out of, and close.
 */
export function afterMenuCloses(fn: () => void, node?: Node | null): void {
  const view = node ? nodeWindow(node) : typeof window === "undefined" ? null : window
  if (!view) return fn()
  let frames = 60
  const tick = () => {
    if (--frames > 0 && view.document.querySelector("[data-lp-context-menu-panel], [data-focus-scope-unmounting]")) view.requestAnimationFrame(tick)
    else view.setTimeout(fn, 0)
  }
  view.requestAnimationFrame(tick)
}

/** Opens the menu of `trigger` (an LpContextMenu's) at a point, as a right-click there would. */
export function openMenuAt(trigger: Element, point: { x: number; y: number }): void {
  const view = nodeWindow(trigger)
  trigger.dispatchEvent(new view.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y, button: 2 }))
}

/*
 * The browser's own menu stays one gesture away: Shift+right-click passes a
 * kit menu by, so a text field's spell-check suggestions, "Inspect" and the
 * rest are still there. Only a real right button counts: Shift+F10 is the
 * keyboard's way to the kit's menu and comes with no pointer at all, so the
 * press before the event is what is read, not the event's own keys.
 *
 * One watcher per window, installed by the first menu that mounts in it.
 */
export interface LastPress {
  type: string
  right: boolean
  shift: boolean
  /** Still held: a long press opens its menu before the finger lifts. */
  down: boolean
  at: number
}

const presses = new WeakMap<Window, LastPress>()
/* A context menu this long after its press is not that press's (a key, a script). */
const PRESS_MS = 4000

function pressFor(event: Event): LastPress | undefined {
  const node = event.target as Node | null
  return node && typeof node.nodeType === "number" ? presses.get(nodeWindow(node)) : undefined
}

/** Starts watching pointer presses in `view`, once per window. */
export function watchPresses(view: Window | null | undefined): void {
  if (!view || presses.has(view)) return
  const last: LastPress = { type: "", right: false, shift: false, down: false, at: 0 }
  presses.set(view, last)
  view.addEventListener(
    "pointerdown",
    (event: PointerEvent) => Object.assign(last, { type: event.pointerType, right: event.button === 2, shift: event.shiftKey, down: true, at: Date.now() }),
    true,
  )
  const up = () => (last.down = false)
  view.addEventListener("pointerup", up, true)
  view.addEventListener("pointercancel", up, true)
}

/** Whether a context menu event is a Shift+right-click, given the press before it. */
export function isNativeRequest(press: LastPress | undefined, event: { isTrusted: boolean; shiftKey: boolean }, now = Date.now()): boolean {
  return event.isTrusted && event.shiftKey && !!press && press.right && press.shift && now - press.at < PRESS_MS
}

/** Whether a context menu event came from a finger or a pen (a long press), given the press before it. */
export function isTouchRequest(press: LastPress | undefined, event: { isTrusted: boolean; pointerType?: string }, now = Date.now()): boolean {
  if (!event.isTrusted) return false
  const type = event.pointerType || (press && now - press.at < PRESS_MS ? press.type : "")
  return type === "touch" || type === "pen"
}

/**
 * A blur that only went to a right-click menu: the field is not being left,
 * and the menu gives focus back as it closes. A field that commits or checks
 * itself on blur skips those.
 */
export function blurIntoMenu(event: FocusEvent): boolean {
  const to = event.relatedTarget as Element | null
  return !!to?.closest?.("[data-lp-context-menu-panel]")
}

/**
 * How far an app lets the browser's own right-click menu through, set for a
 * window by LpPageMenu (LpAppShell's `nativeMenu`):
 *
 * - "allow": kit menus where the kit has them, the browser's everywhere else,
 *   and Shift+right-click passes any kit menu by. What a page in a tab expects.
 * - "fallback": the kit's page menu (Back, Forward, Reload, Copy page link,
 *   the app's items) where nothing else has a menu; Shift+right-click still
 *   reaches the browser's menu, as an escape.
 * - "off": the browser's menu never shows. Shift+right-click opens the kit's
 *   menu like a plain one. What an app embedded in another (a Discord
 *   activity, a desktop shell) wants: the host's "Inspect" and "Save page"
 *   only break it.
 *
 * Under every policy a long press of a finger inside a text field keeps the
 * phone's own menu (paste, look up), and an element marked
 * `data-lp-native-menu` keeps the browser's.
 */
export type NativeMenuPolicy = "allow" | "fallback" | "off"

const policies = new WeakMap<Window, NativeMenuPolicy>()

/** Sets the policy for `view`; "allow" (the default) forgets it. */
export function setNativeMenuPolicy(view: Window | null | undefined, policy: NativeMenuPolicy): void {
  if (!view) return
  if (policy === "allow") policies.delete(view)
  else policies.set(view, policy)
}

/** The policy in force in `view`. */
export function nativeMenuPolicy(view: Window | null | undefined): NativeMenuPolicy {
  return (view && policies.get(view)) || "allow"
}

function policyFor(event: Event): NativeMenuPolicy {
  const node = event.target as Node | null
  return node && typeof node.nodeType === "number" ? nativeMenuPolicy(nodeWindow(node)) : "allow"
}

/** A Shift+right-click: the user asked for the browser's own menu, and the app's policy lets them have it. */
export function wantsNativeMenu(event: MouseEvent): boolean {
  return policyFor(event) !== "off" && isNativeRequest(pressFor(event), event)
}

/** A context menu raised by a long press of a finger or a pen. */
export function fromTouch(event: Event): boolean {
  return isTouchRequest(pressFor(event), event as PointerEvent)
}

/**
 * The keys that ask for a context menu from the keyboard, for `matchesCombo`:
 * a component whose own key handling swallows them (a combobox, a canvas)
 * opens its menu on these itself.
 */
export const MENU_KEYS = ["Shift+F10", "ContextMenu"] as const
