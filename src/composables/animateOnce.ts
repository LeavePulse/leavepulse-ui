/*
 * `element.animate()` for motion that runs again and again on the same element
 * (a row gliding on every data push, a child fading in on every re-render).
 *
 *   animateOnce(node, frames, { duration, easing })
 *
 * Two things a bare `animate()` leaves behind. A finished animation stays
 * attached to its element until the engine decides to drop it, and WebKitGTK
 * never does: a status page that re-rendered its cards on each push held 61k
 * dead animations and grew its web process from 266 MB to 928 MB in ten
 * minutes. And a second run on an element still moving stacks on top of the
 * first instead of replacing it.
 *
 * So the previous run on the same element (and `slot`, for an element that
 * runs two unrelated animations side by side) is cancelled before the new one
 * starts, and a run that finishes is cancelled too, which detaches it. A run
 * with `fill: "forwards"` keeps holding its last frame until the caller is done
 * with it: the `finished` it returns resolves before the cancel, so a leave
 * transition can remove the element first.
 */
const running = new WeakMap<Element, Map<string, Animation>>()

export function animateOnce(
  el: Element,
  frames: Keyframe[] | PropertyIndexedKeyframes,
  options: KeyframeAnimationOptions,
  slot = "",
): Animation {
  let slots = running.get(el)
  if (!slots) running.set(el, (slots = new Map()))
  slots.get(slot)?.cancel()
  const animation = el.animate(frames, options)
  slots.set(slot, animation)
  animation.finished.then(
    () =>
      queueMicrotask(() => {
        animation.cancel()
        release(el, slot, animation)
      }),
    () => release(el, slot, animation),
  )
  return animation
}

/** Stops the run `animateOnce` holds for this element and slot, if one is going. */
export function cancelRunning(el: Element, slot = ""): void {
  running.get(el)?.get(slot)?.cancel()
}

function release(el: Element, slot: string, animation: Animation) {
  const slots = running.get(el)
  if (slots?.get(slot) !== animation) return
  slots.delete(slot)
  if (!slots.size) running.delete(el)
}
