import { computed, ref, watch, type ComputedRef } from "vue"
import { clamp } from "../composables/clamp"
import { startPointerDrag } from "../composables/pointerDrag"
import { nodeWindow } from "../composables/realm"
import { useSpring } from "../composables/useSpring"
import { useWheelValue } from "../composables/useWheelValue"

/*
 * A place along a length, chosen by pointer, keys and wheel: the seek bars of
 * the players and the waveform. A slider's steps are for the keys here; the
 * pointer goes anywhere. Drawn by SliderStrip, or by whoever takes this alone.
 */

/** A mouse notch with Shift arrives as one long sideways move. */
const SHIFTED_NOTCH = 40
const PIXELS_A_STEP = 14

/**
 * The wheel on a strip. True: a notch steps while the strip has the focus.
 * "hover": it steps under the pointer too, for a thin bar aimed at on purpose.
 * A function gets the steps turned instead. False leaves the wheel to the page.
 */
export type StripWheel = boolean | "hover" | ((steps: number) => void)

export interface StripOptions {
  el: () => HTMLElement | null | undefined
  value: () => number
  min?: () => number
  max: () => number
  enabled: () => boolean
  /** What an arrow and a notch move by. */
  step: () => number
  /** What Page Up and Page Down move by. */
  page: () => number
  /** A drag moves the thumb alone, and the value comes once, at the release. */
  commitOnRelease?: () => boolean
  wheel?: () => StripWheel
  /** A new value, as it comes. */
  set: (value: number) => void
  /** The value a drag, a key or a turn of the wheel ended on. */
  commit?: (value: number) => void
  /** A hand is on it, or no longer. */
  hold?: (held: boolean) => void
}

export function useStrip(o: StripOptions) {
  const min = () => o.min?.() ?? 0
  const within = (value: number) => clamp(value, min(), Math.max(min(), o.max()))
  /** Where a drag keeps the thumb with `commitOnRelease`. */
  const held = ref<number | null>(null)
  /** The value under the pointer, and what pointer it was. */
  const hover = ref<number | null>(null)
  const hoverBy = ref("mouse")
  const holding = ref(false)
  /** The hand has moved since it took hold: the thumb is right under it. */
  const dragged = ref(false)
  const shown = computed(() => held.value ?? within(o.value()))
  const isRtl = () => {
    const el = o.el()
    return !!el && nodeWindow(el).getComputedStyle(el).direction === "rtl"
  }

  function valueAt(clientX: number): number {
    const box = o.el()?.getBoundingClientRect()
    if (!box?.width) return min()
    const part = clamp((clientX - box.left) / box.width, 0, 1)
    return min() + (isRtl() ? 1 - part : part) * (o.max() - min())
  }
  function put(value: number) {
    if (o.commitOnRelease?.()) held.value = value
    else o.set(value)
  }
  function take() {
    holding.value = true
    dragged.value = false
    o.hold?.(true)
  }
  function release(completed = true) {
    const last = held.value ?? within(o.value())
    if (completed) {
      if (held.value !== null) o.set(last)
      o.commit?.(last)
    }
    held.value = null
    holding.value = dragged.value = false
    o.hold?.(false)
  }
  /** A key or a notch. False when there is nowhere to go. */
  function go(value: number): boolean {
    const to = within(value)
    if (to === within(o.value())) return false
    o.set(to)
    o.commit?.(to)
    return true
  }

  function onPointerdown(event: PointerEvent) {
    if (!o.enabled() || event.button !== 0) return
    clearWheel()
    take()
    hoverBy.value = event.pointerType
    let last = valueAt(event.clientX)
    hover.value = last
    put(last)
    startPointerDrag(event, {
      move(e) {
        const next = valueAt(e.clientX)
        if (next === last) return
        last = next
        dragged.value = true
        hover.value = next
        put(next)
      },
      end(completed) {
        release(completed)
        if (event.pointerType !== "mouse") hover.value = null
      },
    })
  }
  function onPointermove(event: PointerEvent) {
    if (!o.enabled() || holding.value || event.pointerType === "touch") return
    hoverBy.value = event.pointerType
    hover.value = valueAt(event.clientX)
  }
  function onPointerleave() {
    if (!holding.value) hover.value = null
  }
  function onKeydown(event: KeyboardEvent) {
    if (!o.enabled() || event.altKey || event.ctrlKey || event.metaKey) return
    const side = isRtl() ? -1 : 1
    const now = within(o.value())
    const to: Record<string, number> = {
      ArrowRight: now + o.step() * side,
      ArrowLeft: now - o.step() * side,
      ArrowUp: now + o.step(),
      ArrowDown: now - o.step(),
      PageUp: now + o.page(),
      PageDown: now - o.page(),
      Home: min(),
      End: o.max(),
    }
    if (!(event.key in to)) return
    event.preventDefault()
    go(to[event.key]!)
  }

  const wheel = () => o.wheel?.() ?? true
  /** The wheel holds the thumb until the fingers rest. */
  let swiping = false
  /** Where the swipe is: a few events may come before the value is back. */
  let swiped = 0
  let turned = 0
  function clearWheel() {
    turned = 0
    if (!swiping) return
    swiping = false
    release()
  }
  function step(direction: number): boolean {
    const how = wheel()
    if (typeof how !== "function") return go(within(o.value()) + direction * o.step())
    how(direction)
    return true
  }
  const onWheel = useWheelValue({
    enabled: () => o.enabled() && wheel() !== false && (!holding.value || swiping),
    page: () => o.el()?.clientWidth ?? 0,
    notch: (direction) => (wheel() !== true || !!o.el()?.matches(":focus-within")) && step(direction),
    pixels(delta, axis) {
      const how = wheel()
      if (how !== "hover" && axis === "x" && Math.abs(delta) >= SHIFTED_NOTCH) return step(Math.sign(delta))
      if (typeof how === "function") {
        turned += delta
        const steps = Math.trunc(turned / PIXELS_A_STEP)
        turned -= steps * PIXELS_A_STEP
        if (steps) how(steps)
        return true
      }
      const width = o.el()?.clientWidth
      if (!width) return false
      const from = swiping ? swiped : shown.value
      const to = within(from + (delta / width) * (o.max() - min()) * (axis === "x" && isRtl() ? -1 : 1))
      if (to === from) return false
      swiped = to
      if (!swiping) {
        swiping = true
        take()
      }
      dragged.value = true
      put(to)
      hover.value = to
      return true
    },
    rest: clearWheel,
  })
  return { shown, held, hover, hoverBy, holding, dragged, valueAt, onPointerdown, onPointermove, onPointerleave, onKeydown, onWheel }
}

/** A change shorter than this on the screen is the value running, not a jump. */
const JUMP_PX = 4
/** The longest a value is taken to have been running unseen: a busy page's frame, or a source that tells four times a second. */
const UNSEEN_MS = 400

/**
 * A share (0 to 1) as it is drawn: it runs with its source, and when the
 * source jumps (a line pressed, a key, another track) the drawing springs
 * over to it instead. What springs is only the distance still to go, so the
 * running goes on underneath and a second jump on the way takes over at the
 * speed of the first. Under reduced motion it is simply there.
 *
 * `pace` is how fast the source runs by itself, in shares a second: what a
 * long frame has let it cover is still the run, not a jump.
 */
export function useGlide(source: () => number, o: { width: () => number; pace?: () => number; direct: () => boolean; view: () => Window | undefined }): ComputedRef<number> {
  const behind = useSpring(0, { bounce: 0 }, o.view)
  let seen = 0
  watch(source, (now, was) => {
    const at = performance.now()
    const ran = (Math.min(at - seen, UNSEEN_MS) / 1000) * (o.pace?.() ?? 0)
    seen = at
    const beyond = now > was ? Math.max(0, now - was - ran) : was - now
    if (o.direct() || beyond * o.width() < JUMP_PX) return
    const velocity = behind.velocity.value
    behind.set(behind.value.value + was - now)
    void behind.to(0, { velocity })
  })
  return computed(() => clamp(source() + behind.value.value, 0, 1))
}

