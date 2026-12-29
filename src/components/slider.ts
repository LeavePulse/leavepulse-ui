import { computed, onBeforeUnmount, ref, type Ref } from "vue"
import { useGlide } from "./strip"
import { useWheelValue } from "../composables/useWheelValue"
import { useSpring } from "../composables/useSpring"
import { clamp } from "../composables/clamp"
import { prefersReducedMotion } from "../composables/easing"
import { isHTMLElement, nodeWindow } from "../composables/realm"

/*
 * A knob answers in steps that only ever grow: at rest, larger with the
 * pointer on the slider, largest in the hand, and held so for the whole drag,
 * wherever the pointer goes and wherever it began. Only `scale` is eased: the
 * place comes from the glide, frame by frame, and an eased one would trail it.
 */
export const KNOB_MOTION = "transition-[scale] duration-(--duration-medium) ease-(--ease-swell) motion-reduce:transition-none"
export const KNOB =
  `block size-4 rounded-pill border-2 border-brand bg-surface shadow outline-none ${KNOB_MOTION} group-hover/slider:scale-[1.12] group-data-[dragging]/slider:scale-125 focus-visible:ring-2 focus-visible:ring-ring group-data-[disabled]/slider:scale-100`

/*
 * A value changed from outside (a reset, a preset, a key, a volume set by
 * code) carries the knob and the range over on a spring instead of jumping,
 * and a second change on the way takes over at the speed of the first; while
 * the hand moves they are right under it. reka places both by the value
 * itself, so what is drawn here is only how far they still have to go: the
 * knob is moved by it (`shift`, px) and the range ends at it (`fill`). At rest
 * neither says anything.
 */
export function useKnobGlide(o: {
  /** The value, 0 to 1. */
  share: () => number
  /** The track's length, px. */
  length: () => number
  /** The knob's own size along it: reka keeps it inside the ends by that much. */
  knob: () => number
  direct: () => boolean
  view: () => Window | undefined
}) {
  const drawn = useGlide(o.share, { width: o.length, direct: o.direct, view: o.view })
  return { drawn, shift: computed(() => (drawn.value - o.share()) * Math.max(0, o.length() - o.knob())) }
}

/* How far past an end the track gives, px at most, and how soon it stiffens. */
const RUBBER_MAX = 28
const RUBBER_GIVE = 0.55

/** Rubber-band give for a pull of `over` px past an end: about half at first, never more than `max`. */
export function rubberband(over: number, max = RUBBER_MAX): number {
  const x = Math.abs(over)
  return Math.sign(over) * max * (1 - 1 / ((x * RUBBER_GIVE) / max + 1))
}

/*
 * The drag: `dragging` while a pointer is down on the slider. With `rubber`,
 * pulling past either end gives `stretch` (px; + past the right edge, − past
 * the left), with diminishing returns, and lets go on a spring (bounce 50) so
 * it snaps back with a small overshoot. The slider's size is read once at
 * press, so the stretch it draws never feeds back into the pull.
 */
export function useSliderDrag(options: { rubber?: () => boolean } = {}) {
  const dragging = ref(false)
  /** The hand has moved since it took hold: a press away from the knob brings it over, a drag has it right there. */
  const moved = ref(false)
  let view: Window | null = null
  let box: { left: number; right: number } | null = null
  let el: Element | null = null
  const spring = useSpring(0, { bounce: 50 }, () => (el ? nodeWindow(el) : undefined))

  const move = (event: PointerEvent) => {
    moved.value = true
    if (!box) return
    const over = event.clientX > box.right ? event.clientX - box.right : event.clientX < box.left ? event.clientX - box.left : 0
    spring.set(rubberband(over))
  }
  const end = () => {
    dragging.value = moved.value = false
    view?.removeEventListener("pointerup", end)
    view?.removeEventListener("pointercancel", end)
    view?.removeEventListener("pointermove", move, true)
    view = null
    box = null
    if (spring.value.value !== 0) void spring.to(0)
  }
  /** Taken by a pointer, until a key or the focus's leaving: reka focuses the knob by script, which a browser may count as the keyboard's. */
  const pointed = ref(false)
  function unpoint(event: Event) {
    if (event.type === "focusout" && (event.currentTarget as Element).contains((event as FocusEvent).relatedTarget as Node | null)) return
    pointed.value = false
  }
  function onPointerDown(event: PointerEvent) {
    dragging.value = pointed.value = true
    el = event.currentTarget as Element
    view = el.ownerDocument.defaultView
    view?.addEventListener("pointerup", end)
    view?.addEventListener("pointercancel", end)
    // Ahead of reka's own listener, so that the first move is already known as one when its value comes.
    view?.addEventListener("pointermove", move, true)
    if (options.rubber?.() && view && !prefersReducedMotion(view)) {
      const rect = el.getBoundingClientRect()
      box = { left: rect.left, right: rect.right }
    }
  }
  onBeforeUnmount(end)
  return { dragging, moved, pointed, unpoint, onPointerDown, stretch: spring.value }
}

/*
 * What a stretch of `s` px does to a track `width` px wide: the track scales
 * from its far end, and a point at physical fraction `f` (0 left, 1 right)
 * rides along by the share of the stretch that lies before it.
 */
export function stretchTrack(s: number, width: number): Record<string, string> | undefined {
  if (!s || !width) return undefined
  return { scale: `${1 + Math.abs(s) / width} 1`, transformOrigin: s > 0 ? "left center" : "right center" }
}
export function stretchShift(s: number, f: number): number {
  return s > 0 ? f * s : (1 - f) * s
}

/*
 * The value pill: a tag over the knob that follows it on a softer spring than
 * the knob's own, so it trails a beat behind a drag and leans into the motion
 * (a few degrees, from its speed). `lag` 0..100: 0 keeps up with the knob, 100
 * hangs well back. `fraction` is the knob's place along the track (0..1),
 * `thumb` its width (reka keeps the thumb inside the track by that much).
 */
export function useValuePill(options: {
  fraction: () => number
  lag: () => number
  thumb: number
  root: Ref<{ $el?: Element } | Element | null>
}) {
  const el = () => {
    const r = options.root.value
    return r ? ((r as { $el?: Element }).$el ?? (r as Element)) : null
  }
  const view = () => {
    const node = el()
    return node ? nodeWindow(node) : undefined
  }
  const feel = () => {
    const stiffness = 900 - 7.6 * clamp(options.lag(), 0, 100)
    return { stiffness, damping: 2 * 0.72 * Math.sqrt(stiffness), mass: 1 }
  }
  const pos = useSpring(options.fraction(), feel, view)
  // Read when the value moves, not every frame: the track's width and which way it runs.
  let width = 0
  let flip = 1
  const follow = () => {
    const node = el()
    if (isHTMLElement(node)) {
      width = node.clientWidth
      flip = nodeWindow(node).getComputedStyle(node).direction === "rtl" ? -1 : 1
    }
    void pos.to(options.fraction())
  }

  const style = computed(() => {
    const p = pos.value.value
    // Lean into the motion: px/s along the screen, a degree per 80px/s, a few degrees at most.
    const lean = clamp(((pos.velocity.value * width) / 80) * flip, -7, 7)
    return {
      insetInlineStart: `calc(${p * 100}% + ${(0.5 - p) * options.thumb}px)`,
      rotate: `${lean.toFixed(2)}deg`,
    }
  })
  return { follow, style, pos }
}

/*
 * The pill's own look: risen out of the knob while the slider is hovered, focused or dragged.
 * Keyboard focus is read off the thumb before it (the pill's anchor comes after
 * every thumb), not with `group-has-[:focus-visible]`: a `:has()` under a
 * descendant combinator made Chrome restyle the whole subtree around any
 * element inserted anywhere on the page, and a file tree mounting its rows a
 * batch a frame restyled every row it had, each frame.
 */
export const PILL_ANCHOR = "pointer-events-none absolute bottom-full mb-2 size-0 origin-bottom"
export const PILL =
  "absolute bottom-0 left-0 origin-bottom -translate-x-1/2 translate-y-2 scale-50 rounded-pill bg-ink px-2 py-0.5 text-[11px] font-medium whitespace-nowrap tabular-nums text-ink-inverse opacity-0 shadow-sm transition-[opacity,scale,translate] duration-[var(--duration-fast)] ease-[var(--ease-spring)] group-hover/slider:translate-y-0 group-hover/slider:scale-100 group-hover/slider:opacity-100 [[data-part=thumb]:focus-visible~*>&]:translate-y-0 [[data-part=thumb]:focus-visible~*>&]:scale-100 [[data-part=thumb]:focus-visible~*>&]:opacity-100 group-data-[dragging]/slider:translate-y-0 group-data-[dragging]/slider:scale-100 group-data-[dragging]/slider:opacity-100 motion-reduce:transition-none"

/*
 * The wake: a row of bars with no thumb. Every bar the value crosses takes
 * energy from how fast it was crossed (a saturating curve, so a fling tops
 * out rather than shooting off), and every bar loses the same fraction of its
 * energy each frame. The bars crossed last are the tallest, so the wave is
 * always highest at the hand and dies away behind it. A bar stands
 * 1 + 1.6·energy times its height: 2.6× at most.
 */
export const WAKE_BARS = 36
export const WAKE_RISE = 1.6
const WAKE_DECAY = 0.9 // kept per 1/60 s
const WAKE_SPEED = 2 // share of the row per second that gives ~63% of full energy

/** Indices of the bars whose centres lie between two places along the row (0..1), the far one included. */
export function barsCrossed(from: number, to: number, count = WAKE_BARS): number[] {
  const lo = Math.min(from, to)
  const hi = Math.max(from, to)
  const out: number[] = []
  for (let i = 0; i < count; i++) {
    const c = (i + 0.5) / count
    if (c >= lo && c <= hi && c !== from) out.push(i)
  }
  return out
}

/** Energy a bar takes from a crossing at `speed` (share of the row per second): 0..1, saturating. */
export const wakeEnergy = (speed: number): number => 1 - Math.exp(-Math.abs(speed) / WAKE_SPEED)

/** One frame's decay over `dt` seconds: the same fraction for every bar. */
export const wakeDecay = (energy: number, dt: number): number => energy * WAKE_DECAY ** (dt * 60)

export function useWake(root: () => Element | null) {
  const energy = ref<number[]>(Array.from({ length: WAKE_BARS }, () => 0))
  let frame = 0
  let last = 0
  let lastMove = 0
  const view = () => {
    const node = root()
    return node ? nodeWindow(node) : undefined
  }
  function tick(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    let alive = false
    energy.value = energy.value.map((e) => {
      const next = wakeDecay(e, dt)
      if (next > 0.002) alive = true
      return next > 0.002 ? next : 0
    })
    frame = alive ? view()!.requestAnimationFrame(tick) : 0
  }
  /** The value went from one place to another (0..1) by the user's hand. */
  function cross(from: number, to: number) {
    const w = view()
    if (!w || prefersReducedMotion(w)) return
    const now = w.performance.now()
    const dt = Math.max(0.008, (now - lastMove) / 1000)
    lastMove = now
    const e = wakeEnergy((to - from) / dt)
    const crossed = barsCrossed(from, to)
    if (!crossed.length) return
    energy.value = energy.value.map((v, i) => (crossed.includes(i) ? Math.max(v, e) : v))
    if (!frame) {
      last = now
      frame = w.requestAnimationFrame(tick)
    }
  }
  onBeforeUnmount(() => {
    if (frame) view()?.cancelAnimationFrame(frame)
  })
  return { energy, cross }
}

/*
 * The wheel on a slider (useWheelValue). A notch steps the value by `step`,
 * toward more as it rolls down, but only while the slider has focus: a
 * horizontal slider under a rolling wheel must not stop the page. A sideways
 * swipe or Shift + wheel moves the thumb with the fingers on hover (rightward
 * is more, mirrored in RTL), emitting only whole steps, and commits once they
 * rest. Two thumbs: the focused one moves, else the one nearest the pointer,
 * and neither passes the other (`minGap`). At an end the page scrolls on.
 * `wheeling` is true while a swipe moves the thumb, so the glide stands down.
 */
export function useSliderWheel(o: {
  values: () => number[]
  min: () => number
  max: () => number
  step: () => number
  minGap?: () => number
  disabled: () => boolean
  root: () => Element | null
  /** It stands up: rolling up is more. */
  upright?: () => boolean
  /** The new values, live. */
  set: (values: number[]) => void
  /** The values once a notch lands or a swipe rests. */
  commit: (values: number[]) => void
}) {
  const wheeling = ref(false)
  let index = 0
  let drift: number | null = null

  const bounds = (i: number, values: number[]): [number, number] => {
    const gap = o.minGap?.() ?? 0
    return [i > 0 ? values[i - 1]! + gap : o.min(), i < values.length - 1 ? values[i + 1]! - gap : o.max()]
  }
  const snap = (v: number) => {
    const step = o.step()
    const places = (String(step).split(".")[1] ?? "").length
    return Number((Math.round((v - o.min()) / step) * step + o.min()).toFixed(places))
  }
  const put = (v: number) => {
    const values = o.values().slice()
    values[index] = v
    o.set(values)
    return values
  }

  const handler = useWheelValue({
    enabled: () => !o.disabled(),
    page: () => o.root()?.clientWidth ?? 0,
    notchNeedsFocus: true,
    notch(rolled) {
      const dir = o.upright?.() ? -rolled : rolled
      const values = o.values()
      const [lo, hi] = bounds(index, values)
      const next = clamp(snap(values[index]! + dir * o.step()), lo, hi)
      if (next === values[index]) return false
      o.commit(put(next))
      return true
    },
    pixels(delta, axis) {
      const el = o.root()
      const width = o.upright?.() ? el?.clientHeight : el?.clientWidth
      if (!el || !width) return false
      const values = o.values()
      const [lo, hi] = bounds(index, values)
      const flip = o.upright?.() && axis === "y" ? -1 : axis === "x" && nodeWindow(el).getComputedStyle(el).direction === "rtl" ? -1 : 1
      const from = drift ?? values[index]!
      const next = clamp(from + (flip * delta * (o.max() - o.min())) / width, lo, hi)
      if (next === from) return false
      drift = next
      wheeling.value = true
      const stepped = clamp(snap(next), lo, hi)
      if (stepped !== values[index]) put(stepped)
      return true
    },
    rest() {
      drift = null
      wheeling.value = false
      o.commit(o.values())
    },
  })

  function onWheel(event: WheelEvent) {
    const thumbs = [...(o.root()?.querySelectorAll('[role="slider"]') ?? [])]
    if (drift === null && thumbs.length > 1) {
      // The focused thumb, else the one nearest the pointer.
      const focused = thumbs.findIndex((t) => t.matches(":focus"))
      const near = (t: Element) => {
        const box = t.getBoundingClientRect()
        return Math.abs(box.left + box.width / 2 - event.clientX)
      }
      index = focused >= 0 ? focused : thumbs.reduce((best, t, i) => (near(t) < near(thumbs[best]!) ? i : best), 0)
    }
    handler(event)
  }
  return { wheeling, onWheel }
}
