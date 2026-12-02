import { computed, inject, onBeforeUnmount, provide, ref, watch, type ComputedRef, type InjectionKey, type Ref } from "vue"
import { prefersReducedMotion } from "./easing"
import { isHTMLElement, nodeWindow } from "./realm"
import { useSpring } from "./useSpring"

/*
 * One floating panel that MOVES between neighbours instead of closing and
 * opening again: the tip along a toolbar, the profile card along a row of
 * faces. LpTooltipProvider stands up the group; LpTooltip and LpHoverCard
 * each join a lane of it ("tips", "cards"), so a tip never travels into a card.
 *
 * - When a panel opens while a neighbour in its lane is open (keyboard focus
 *   moving on, a card whose trigger was entered), the neighbour is shut at
 *   once and the new panel starts where the old one stood.
 * - When it opens within `window` ms of a neighbour closing (the pointer
 *   crossed the gap between two buttons), the same: the old one's exit is cut
 *   and the new one starts from where the old one was.
 * - From there one spring carries it to its own place. The panel stays hidden
 *   for the frame or two reka needs to place it, so it is never seen at its
 *   destination first.
 * - Reduced motion: the old one goes and the new one is simply there.
 * - A panel that closes holds still for GRACE_MS before its exit plays: the
 *   pointer crossing the gap to the next button would otherwise catch the old
 *   tip starting to fade, then the new one arriving, which read as a blink.
 *
 * `recent()` tells a member that it should open without its delay (a card's
 * long open delay is for the first one; running along the faces is not
 * "passing by").
 */

interface Member {
  close: () => void
  panel: () => HTMLElement | null
}

interface Lane {
  current: Member | null
  last: { rect: DOMRect; at: number; panel: HTMLElement } | null
}

export interface TravelGroup {
  lanes: Record<"tips" | "cards", Lane>
  /** Ms after a close in which the next open travels from it. */
  window: () => number
  enabled: () => boolean
}

const KEY: InjectionKey<TravelGroup> = Symbol("lp-travel-group")

/** Stand up a group: the panels below travel between each other. */
export function provideTravelGroup(options: { window: () => number; enabled: () => boolean }): TravelGroup {
  const group: TravelGroup = { lanes: { tips: { current: null, last: null }, cards: { current: null, last: null } }, ...options }
  provide(KEY, group)
  return group
}

/* How long a closing panel waits before its exit plays, in case a neighbour opens and it travels instead. */
const GRACE_MS = 90

/* A panel cut short by its successor: gone at once, its exit not played. */
function cut(panel: HTMLElement | null | undefined) {
  if (panel) panel.style.visibility = "hidden"
}

export interface Travel {
  /** Bind on the panel: the offset it travels from (undefined at rest). */
  style: ComputedRef<Record<string, string> | undefined>
  /** True while it is on its way from a neighbour. */
  travelling: ComputedRef<boolean>
  /** A neighbour is open or just closed: open without waiting. */
  recent: () => boolean
  /** Whether this panel is in a travelling group at all. */
  grouped: boolean
}

export function useTravel(options: {
  lane: "tips" | "cards"
  open: Ref<boolean>
  panel: () => HTMLElement | null
  close: () => void
  /** Off for this member (a tip that follows the cursor). */
  enabled?: () => boolean
}): Travel {
  const group = inject(KEY, null)
  const offset = ref({ x: 0, y: 0 })
  const pending = ref(false)
  const moving = ref(false)
  // Inline, so the panel needs no stylesheet of ours: hidden until placed,
  // then offset with its own enter animation off (it is moving, not appearing).
  const style = computed((): Record<string, string> | undefined => {
    if (pending.value) return { visibility: "hidden", animation: "none" }
    if (moving.value) return { translate: `${offset.value.x}px ${offset.value.y}px`, animation: "none" }
    return undefined
  })
  const travelling = computed(() => pending.value || moving.value)
  if (!group) return { style, travelling, recent: () => false, grouped: false }

  const lane = group.lanes[options.lane]
  const on = () => group.enabled() && (options.enabled?.() ?? true)
  const me: Member = { close: options.close, panel: options.panel }
  const win = () => {
    const el = options.panel()
    return el ? nodeWindow(el) : typeof window === "undefined" ? undefined : window
  }
  const p = useSpring(0, { bounce: 18 }, win)
  watch(p.value, (t) => {
    if (moving.value) offset.value = { x: from.x * t, y: from.y * t }
  })
  let from = { x: 0, y: 0 }
  let run = 0

  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now())
  const recent = () => {
    if (!on()) return false
    if (lane.current && lane.current !== me) return true
    return !!lane.last && now() - lane.last.at < group.window()
  }

  function start(source: DOMRect) {
    const id = ++run
    const view = win()
    if (!view || prefersReducedMotion(view)) return
    pending.value = true
    let frames = 0
    const measure = () => {
      if (id !== run) return
      const el = options.panel()
      const rect = isHTMLElement(el) ? el.getBoundingClientRect() : null
      // reka parks the panel off screen until it has been placed.
      if (!rect || rect.width === 0 || rect.bottom <= 0) {
        if (++frames < 12) return void view.requestAnimationFrame(measure)
        pending.value = false
        return
      }
      from = {
        x: source.left + source.width / 2 - (rect.left + rect.width / 2),
        y: source.top + source.height / 2 - (rect.top + rect.height / 2),
      }
      offset.value = from
      moving.value = true
      pending.value = false
      p.set(1)
      void p.to(0).then(() => {
        if (id === run) moving.value = false
      })
    }
    view.requestAnimationFrame(measure)
  }

  watch(options.open, (open) => {
    if (open) {
      // The same element again (reopened during its exit): seen again.
      options.panel()?.style.removeProperty("visibility")
      options.panel()?.style.removeProperty("animation-delay")
      if (!on()) return
      let source: DOMRect | null = null
      const prev = lane.current
      if (prev && prev !== me) {
        const el = prev.panel()
        if (el) source = el.getBoundingClientRect()
        prev.close()
        cut(el)
      } else if (lane.last && now() - lane.last.at < group.window()) {
        source = lane.last.rect
        cut(lane.last.panel)
      }
      lane.current = me
      lane.last = null
      if (source && source.width) start(source)
      return
    }
    run++
    pending.value = false
    moving.value = false
    p.stop()
    if (lane.current !== me) return
    lane.current = null
    const el = options.panel()
    if (el) {
      lane.last = { rect: el.getBoundingClientRect(), at: now(), panel: el }
      // Its exit waits a beat: a neighbour opening in that time cuts it, and the tip travels without a flicker.
      if (on() && !prefersReducedMotion(nodeWindow(el))) el.style.animationDelay = `${GRACE_MS}ms`
    }
  })

  onBeforeUnmount(() => {
    if (lane.current === me) lane.current = null
  })

  return { style, travelling, recent, grouped: true }
}
