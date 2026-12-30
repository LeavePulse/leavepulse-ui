import { onBeforeUnmount, onMounted, onScopeDispose, ref, shallowReactive, watch, type Ref } from "vue"
import { nodeWindow } from "./realm"

/*
 * What stands at the foot of the window and must stay in reach: a player's
 * buttons, a phone's bottom bar. The toaster asks and stands above it. (`--lp-shell-bottom` says as
 * much to what is inside LpAppShell; toasts are outside it.)
 */
interface Foot {
  el: () => HTMLElement | null | undefined
  /** It is at the foot now, not somewhere in a page. */
  standing: (el: HTMLElement) => boolean
}
const feet = shallowReactive(new Set<Foot>())

export function useFoot(el: Foot["el"], standing: Foot["standing"] = () => true): void {
  const foot: Foot = { el, standing }
  onMounted(() => feet.add(foot))
  onBeforeUnmount(() => feet.delete(foot))
}

/** Pixels from the window's foot to the top of what stands there under `box`, while `active`; no more than leaves the box on the screen. */
export function useFootLift(box: () => HTMLElement | null | undefined, active: () => boolean): Ref<number> {
  const lift = ref(0)
  let timer: ReturnType<typeof setInterval> | undefined

  function measure() {
    const own = box()
    if (!own) return
    const win = nodeWindow(own)
    const { left, right, height } = own.getBoundingClientRect()
    let up = 0
    for (const foot of feet) {
      const el = foot.el()
      if (!el || el.ownerDocument !== own.ownerDocument || !foot.standing(el)) continue
      const there = el.getBoundingClientRect()
      if (there.height && there.top < win.innerHeight && there.right > left && there.left < right) up = Math.max(up, win.innerHeight - there.top)
    }
    // An on-screen keyboard may lie over the page instead of making it shorter.
    const seen = win.visualViewport
    if (up && seen && seen.scale === 1) up = Math.max(up, win.innerHeight - seen.height - seen.offsetTop)
    lift.value = Math.round(Math.max(0, Math.min(up, win.innerHeight - height)))
  }

  // Looked at a few times a second, and only with something to show and something to keep clear of: a sheet opens, a phone turns, a keyboard comes.
  watch(
    () => active() && feet.size > 0,
    (now) => {
      clearInterval(timer)
      if (now) timer = setInterval(measure, 150)
      if (now || !feet.size) measure()
    },
    { flush: "post" },
  )
  onScopeDispose(() => clearInterval(timer))
  return lift
}
