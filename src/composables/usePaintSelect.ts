import { onBeforeUnmount, readonly, toValue, watch, type MaybeRefOrGetter, type Ref } from "vue"
import { MENU_CLAIM_EVENT, useEdgeScroll } from "./dragPress"
import { HOLD_TO_DRAG_MS } from "./gesture"
import { createGesture } from "./useGesture"
import { useHotkeys, type HotkeyHelp } from "./useHotkeys"
import { nodeWindow } from "./useView"

/*
 * Paint selection: press on one item's tick and sweep across the others, and
 * every item the pointer passes takes the state the first one is switching
 * to. Starting on an unticked item ticks the run, starting on a ticked one
 * clears it, and sweeping back un-paints what the stroke covered, restoring
 * the items as they were before it. Near the edge of the scrolling box the list
 * scrolls on its own, so a stroke can run past what is visible. However the
 * rows come to move under the pointer, the run ends at the one it is let go over.
 *
 * Items are found in the DOM by `data-paint-key`, in document order, so the
 * run follows what the user sees (sorted, filtered, collapsed groups skipped).
 * A mouse or pen paints at once. A finger holds still for HOLD_TO_DRAG_MS first, so a
 * swipe through the list still scrolls it (the gesture engine's `holdToDrag`).
 *
 * The press itself ticks the first item, so the click the browser sends after
 * the stroke is swallowed before the item's own handler sees it; otherwise the
 * first item would toggle back.
 *
 * `onPointerDown(event, key, { hold })` makes any pointer hold first. That is
 * how a list without visible ticks enters selection: a quick click on the row
 * stays the row's click, a long press selects it and the same press goes on
 * painting.
 */
export interface UsePaintSelectOptions<K> {
  /** The element that holds the items. */
  root: Ref<HTMLElement | null>
  selection: () => readonly K[]
  set: (keys: K[]) => void
  /** Turn painting off without unmounting (e.g. selection mode is off). */
  enabled?: MaybeRefOrGetter<boolean>
  /** Map an item's `data-paint-key` back to its key. Defaults to the string itself. */
  resolve?: (raw: string) => K | undefined
  /** Every key, for Ctrl+A while the focus is inside `root`. Omit to leave Ctrl+A alone. */
  selectAll?: () => K[]
  /** How Ctrl+A is listed in the shortcuts reference. */
  help?: MaybeRefOrGetter<HotkeyHelp | undefined>
  /**
   * Every key in the order shown, for a list that does not keep all its items
   * in the DOM (a windowed one): a stroke then runs over rows mounted as it
   * scrolls. Omit to read the items' `data-paint-key` in document order.
   */
  order?: () => K[]
}

interface Stroke<K> {
  keys: K[]
  anchor: number
  paint: boolean
  before: Set<K>
  x: number
  y: number
}

export function usePaintSelect<K = string>(options: UsePaintSelectOptions<K>) {
  const resolve = options.resolve ?? ((raw: string) => raw as unknown as K)
  let stroke: Stroke<K> | null = null
  const enabled = () => toValue(options.enabled) ?? true

  function keysInView(): K[] {
    if (options.order) return options.order()
    const items = options.root.value?.querySelectorAll<HTMLElement>("[data-paint-key]") ?? []
    const out: K[] = []
    for (const item of items) {
      if (item.offsetParent === null) continue
      const key = resolve(item.dataset.paintKey ?? "")
      if (key !== undefined) out.push(key)
    }
    return out
  }

  function keyAt(x: number, y: number): K | undefined {
    const item = options.root.value?.ownerDocument.elementFromPoint(x, y)?.closest<HTMLElement>("[data-paint-key]")
    if (!item || !options.root.value?.contains(item)) return undefined
    return resolve(item.dataset.paintKey ?? "")
  }

  /** Paint up to the row under the pointer; false when no row of the list is there. */
  function extend(): boolean {
    if (!stroke) return false
    const key = keyAt(stroke.x, stroke.y)
    const at = key === undefined ? -1 : stroke.keys.indexOf(key)
    if (at < 0) return false
    const [lo, hi] = at < stroke.anchor ? [at, stroke.anchor] : [stroke.anchor, at]
    const next = new Set(stroke.before)
    for (let i = lo; i <= hi; i++) {
      const k = stroke.keys[i]!
      if (stroke.paint) next.add(k)
      else next.delete(k)
    }
    options.set([...next])
    return true
  }

  /*
   * The rows also change under a pointer that keeps still: a wheel, or the box
   * scrolling on after the last move. Looked up a frame after the scroll, when
   * a windowed list has drawn the rows it scrolled to.
   */
  let frame = 0
  let view: Window | null = null
  function look() {
    if (frame || !view) return
    frame = view.requestAnimationFrame(() => {
      frame = 0
      extend()
    })
  }
  function watchScroll(host: Window | null) {
    view?.removeEventListener("scroll", look, true)
    if (frame) view?.cancelAnimationFrame(frame)
    frame = 0
    view = host
    view?.addEventListener("scroll", look, { capture: true, passive: true })
  }

  /* The run ends at the row let go over; one not drawn yet is looked up a frame later. */
  function settle(x: number, y: number) {
    const last = stroke
    if (!last) return
    last.x = x
    last.y = y
    const host = view
    if (extend() || !host) return
    host.requestAnimationFrame(() => {
      if (stroke) return
      stroke = last
      extend()
      stroke = null
    })
  }

  let pressed: { key: K; hold?: number } | null = null
  const edges = useEdgeScroll(options.root, (x, y) => {
    if (!stroke) return
    stroke.x = x
    stroke.y = y
    extend()
  })

  function begin(key: K, x: number, y: number): boolean {
    const keys = keysInView()
    const anchor = keys.indexOf(key)
    if (anchor < 0) return false
    const before = new Set(options.selection())
    stroke = { keys, anchor, paint: !before.has(key), before, x, y }
    extend()
    return true
  }

  const gesture = createGesture({
    enabled,
    followWindow: true,
    claim: true,
    holdToDrag: {
      when: () => true,
      delay: (event) => pressed?.hold ?? (event.pointerType === "touch" ? HOLD_TO_DRAG_MS : 0),
    },
    onDragStart: ({ start }) => {
      if (!pressed || !begin(pressed.key, start.x, start.y)) return gesture.cancel()
      options.root.value?.style.setProperty("user-select", "none")
      edges.start(start.x, start.y)
      watchScroll(options.root.value ? nodeWindow(options.root.value) : null)
    },
    onDrag: ({ point }) => {
      if (!stroke) return
      stroke.x = point.x
      stroke.y = point.y
      edges.at(point.x, point.y)
      extend()
    },
    onDragEnd: ({ cancelled, point }) => {
      if (!cancelled) settle(point.x, point.y)
      else if (stroke) options.set([...stroke.before])
      watchScroll(null)
      stroke = null
      pressed = null
      edges.stop()
      options.root.value?.style.removeProperty("user-select")
    },
  })

  watch(
    options.root,
    (el, _, onCleanup) => {
      if (!el) return
      const { onTouchmove, onMenuClaim, onDragstart, onContextmenu } = gesture.handlers
      el.addEventListener("touchmove", onTouchmove, { passive: false })
      el.addEventListener(MENU_CLAIM_EVENT, onMenuClaim)
      el.addEventListener("dragstart", onDragstart)
      el.addEventListener("contextmenu", onContextmenu, true)
      onCleanup(() => {
        el.removeEventListener("touchmove", onTouchmove)
        el.removeEventListener(MENU_CLAIM_EVENT, onMenuClaim)
        el.removeEventListener("dragstart", onDragstart)
        el.removeEventListener("contextmenu", onContextmenu, true)
      })
    },
    { immediate: true, flush: "post" },
  )
  onBeforeUnmount(() => {
    gesture.cancel()
    gesture.dispose()
  })

  /** Bind to `pointerdown` on the item's tick (or the whole item). */
  function onPointerDown(event: PointerEvent, key: K, behaviour: { hold?: number } = {}) {
    if (!enabled() || event.button !== 0 || gesture.dragging.value) return
    pressed = { key, hold: behaviour.hold }
    gesture.handlers.onPointerdown(event)
  }

  useHotkeys(
    () =>
      options.selectAll && enabled()
        ? [
            {
              key: "a",
              code: "KeyA",
              ctrl: true,
              help: toValue(options.help),
              handler: () => options.set(options.selectAll!()),
            },
          ]
        : [],
    { scope: options.root },
  )

  /** True while a stroke is painting, for UI that reacts to it (a tick column revealing). */
  return { onPointerDown, painting: readonly(gesture.dragging) }
}
