import { nodeWindow } from "./realm"
import { computed, onBeforeUnmount, ref, watch, type Ref } from "vue"
import { lpIdle, lpUnseen } from "./idle"

/*
 * "Is this element on screen RIGHT NOW, in a tab someone is looking at?"
 *
 * useReveal answers a one-way question (has it ever been seen) for entrances.
 * A looping effect needs the live answer: a sheen sweeping text below the fold
 * or a typewriter cycling in a background tab spends frames and battery on
 * nothing, and on a dashboard of them that adds up. So this flips both ways,
 * and the loop pauses while it is false.
 *
 * The window going idle (composables/idle.ts: hidden, minimised, unfocused
 * for a while, or the app's power saving) counts as out of view too, unless
 * `idle: false`: then only a window nobody can see (hidden or minimised)
 * does, for what shows work under way or is not a show at all (an agent's
 * mark, loading the next page of a list). Someone may watch it from a second
 * monitor while another window has the focus.
 *
 * Without IntersectionObserver (old WebKitGTK, tests) the element counts as on
 * screen: better a loop that runs than one that never starts.
 */
export interface UseInView {
  /** Attach to the element to watch. */
  el: Ref<Element | null>
  /** On screen and the page visible. */
  inView: Ref<boolean>
}

export function useInView(options: { rootMargin?: string; threshold?: number; idle?: boolean } = {}): UseInView {
  const el = ref<Element | null>(null)
  const intersecting = ref(typeof IntersectionObserver === "undefined")
  const resting = computed(() => (options.idle === false ? lpUnseen() : lpIdle()))
  const inView = ref(false)
  let observer: IntersectionObserver | null = null

  const sync = () => (inView.value = intersecting.value && !resting.value)
  watch(resting, sync)

  watch(
    el,
    (node) => {
      observer?.disconnect()
      observer = null
      if (!node || typeof IntersectionObserver === "undefined") return sync()
      observer = new (nodeWindow(node).IntersectionObserver)(
        (entries) => {
          intersecting.value = entries.some((entry) => entry.isIntersecting)
          sync()
        },
        { rootMargin: options.rootMargin ?? "0px", threshold: options.threshold ?? 0 },
      )
      observer.observe(node)
    },
    { immediate: true, flush: "post" },
  )

  onBeforeUnmount(() => observer?.disconnect())

  return { el, inView }
}
