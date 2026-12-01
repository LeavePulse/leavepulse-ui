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
  if (event.target !== event.currentTarget) return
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
  if (!trigger) return
  event.preventDefault()
  event.stopPropagation()
  const from = event.currentTarget as HTMLElement
  const keyboard = event.clientX === 0 && event.clientY === 0
  const box = from.getBoundingClientRect()
  const view = nodeWindow(from)
  trigger.dispatchEvent(
    new view.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: keyboard ? box.left + box.width / 2 : event.clientX, clientY: keyboard ? box.bottom : event.clientY, button: 2 }),
  )
}
