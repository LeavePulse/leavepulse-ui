import { computed, inject, nextTick, onBeforeUnmount, provide, ref, watch, type ComputedRef, type InjectionKey, type Ref } from "vue"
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
 *   destination first; the old one stays on screen, its exit frozen, through
 *   those frames and is hidden in the same frame the new one shows where it
 *   stood. Hiding it at the open left a frame or two with no tip at all,
 *   which read as the tip vanishing between two buttons.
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

/* Panels being handed over. One that opens again meanwhile leaves the set, and its successor no longer hides it. */
const held = new WeakSet<HTMLElement>()

/*
 * The exit is stopped on the animation itself, not by the panel's inline
 * style: reka writes `animation` there on every render, and the shorthand
 * takes a delay or a play state set beside it away.
 */
const playing = (panel: HTMLElement) => panel.getAnimations?.() ?? []
const resume = (list: Animation[]) => list.forEach((a) => a.playState === "paused" && a.play())

/* A panel being handed over: held as it is (its exit frozen) until its successor is placed. */
function hold(panel: HTMLElement) {
  held.add(panel)
  const stop = () => held.has(panel) && playing(panel).forEach((a) => a.pause())
  stop()
  // Closed a moment ago by its successor, it has yet to render its exit.
  void nextTick(stop)
}

/* Its successor is placed: gone, and its exit runs on unseen so the panel still unmounts. */
function release(panel: HTMLElement) {
  if (!held.delete(panel)) return
  cut(panel)
  resume(playing(panel))
}

/* A panel that closes waits a beat: a neighbour opening in that time takes it over, and the tip travels without a flicker. */
function linger(panel: HTMLElement, win: Window) {
  void nextTick(() => {
    const list = playing(panel)
    list.forEach((a) => a.pause())
    win.setTimeout(() => held.has(panel) || resume(list), GRACE_MS)
  })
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
  /* The neighbour this panel is taking over from, kept on screen until this one is placed. */
  let handing: HTMLElement | null = null
  const handOver = () => {
    if (handing) release(handing)
    handing = null
  }

  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now())
  const recent = () => {
    if (!on()) return false
    if (lane.current && lane.current !== me) return true
    return !!lane.last && now() - lane.last.at < group.window()
  }

  function start(source: DOMRect) {
    const id = ++run
    const view = win()
    if (!view || prefersReducedMotion(view)) return handOver()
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
        handOver()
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
      void nextTick(() => {
        if (id !== run) return
        // It is moving, not appearing: its entrance is over before it is seen (reka drops our `animation: none`).
        playing(el as HTMLElement).forEach((a) => a.finish())
        // Same frame: the new one shows where the old one stood as the old one goes.
        handOver()
      })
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
      const self = options.panel()
      if (self) held.delete(self)
      handOver()
      if (!on()) return
      let source: DOMRect | null = null
      let old: HTMLElement | null = null
      const prev = lane.current
      if (prev && prev !== me) {
        old = prev.panel()
        if (old) source = old.getBoundingClientRect()
        prev.close()
      } else if (lane.last && now() - lane.last.at < group.window()) {
        source = lane.last.rect
        old = lane.last.panel
      }
      lane.current = me
      lane.last = null
      if (old && old !== options.panel()) {
        hold(old)
        handing = old
      }
      if (source && source.width) start(source)
      else handOver()
      return
    }
    run++
    handOver()
    pending.value = false
    moving.value = false
    p.stop()
    if (lane.current !== me) return
    lane.current = null
    const el = options.panel()
    if (el) {
      lane.last = { rect: el.getBoundingClientRect(), at: now(), panel: el }
      if (on() && !prefersReducedMotion(nodeWindow(el))) linger(el, nodeWindow(el))
    }
  })

  onBeforeUnmount(() => {
    handOver()
    if (lane.current === me) lane.current = null
  })

  return { style, travelling, recent, grouped: true }
}
