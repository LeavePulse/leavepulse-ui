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
  const trigger = root.querySelector<HTMLElement>(":scope > .contents, :scope > [data-lp-context-menu]")
  if (!trigger) return
  event.preventDefault()
  const view = root.ownerDocument.defaultView ?? window
  trigger.dispatchEvent(
    new view.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: event.clientX, clientY: event.clientY, screenX: event.screenX, screenY: event.screenY, button: 2 }),
  )
}
