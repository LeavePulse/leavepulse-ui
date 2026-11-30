import { onBeforeUnmount, ref, type Ref } from "vue"
import { durationToken, easingToken, prefersReducedMotion } from "./easing"
import { useSound } from "../sound/useSound"

/*
 * A press that has to be meant: the button for a delete, a reset, a revoke,
 * confirmed on the button itself instead of in a dialog.
 *
 * - `again`: the first press arms the button and says so ("Confirm?"), the
 *   second within `timeout` goes through. Escape, focus leaving or the time
 *   running out disarm it.
 * - `hold`: the press has to be held for `holdMs` (pointer, or Space/Enter on
 *   the focused button) while a fill crosses the button; letting go early,
 *   leaving the button or the browser taking the touch for a scroll undoes it.
 *   A plain click nudges the button and says to hold. A key that presses the
 *   button from afar (its hotkey) cannot be held, so it confirms the `again`
 *   way.
 *
 * What goes through is the element's real click, so whatever hangs on it (an
 * `@click`, a router link, a form submit, the button's `action`) runs exactly
 * as for a plain button. Everything else is stopped in the capture phase,
 * before the page's own listeners on the element see it.
 */

export type ConfirmPressMode = "again" | "hold"

export type ConfirmPressState = "idle" | "armed" | "holding" | "done"

export interface ConfirmPressOptions {
  mode: () => ConfirmPressMode | undefined
  /** How long a hold takes, ms. */
  holdMs: () => number
  /** How long an armed `again` waits for the second press, ms. */
  timeout: () => number
  element: () => HTMLElement | null
  /** No presses at all while true (disabled, busy). */
  blocked: () => boolean
}

export interface ConfirmPress {
  state: Ref<ConfirmPressState>
  /** Bumped when a press needs telling how to confirm (a click on a hold button). */
  nudged: Ref<number>
  /**
   * The click guard, for the element's capture phase. `remote` marks a click
   * from afar (a hotkey), which a hold button confirms the `again` way.
   * Returns true when the click goes through.
   */
  guard: (event: MouseEvent, remote?: boolean) => boolean
  handlers: {
    onPointerdown: (event: PointerEvent) => void
    onPointerup: (event: PointerEvent) => void
    onPointerleave: (event: PointerEvent) => void
    onPointercancel: (event: PointerEvent) => void
    onKeydown: (event: KeyboardEvent) => void
    onKeyup: (event: KeyboardEvent) => void
    onFocusout: (event: FocusEvent) => void
    onContextmenu: (event: Event) => void
  }
  /** Back to idle, as if nothing had been pressed. */
  reset: () => void
}

/* The click a completed hold's own release makes comes this soon after it, or not at all. */
const RELEASE_CLICK_MS = 600
/* How long the full fill stays before it clears. */
const DONE_MS = 450

const PRESS_KEYS = new Set(["Enter", " "])

export function useConfirmPress(options: ConfirmPressOptions): ConfirmPress {
  const state = ref<ConfirmPressState>("idle")
  const nudged = ref(0)
  const sound = useSound()
  let passing = false
  let swallowUntil = 0
  let timer = 0

  const clearTimer = () => {
    if (timer) window.clearTimeout(timer)
    timer = 0
  }
  const after = (ms: number, run: () => void) => {
    clearTimer()
    timer = window.setTimeout(() => {
      timer = 0
      run()
    }, ms)
  }

  function reset() {
    clearTimer()
    state.value = "idle"
  }

  function arm() {
    state.value = "armed"
    after(options.timeout(), reset)
  }

  function nudge() {
    nudged.value++
    const el = options.element()
    if (!el || prefersReducedMotion()) return
    el.animate(
      [{ translate: "0" }, { translate: "-3px 0" }, { translate: "3px 0" }, { translate: "0" }],
      { duration: durationToken("duration-medium", 220, el), easing: easingToken("ease-emphasized", undefined, el) },
    )
  }

  /* Send the real click through the guard. */
  function pass() {
    const el = options.element()
    if (!el) return
    passing = true
    try {
      el.click()
    } finally {
      passing = false
    }
  }

  function guard(event: MouseEvent, remote = false): boolean {
    const mode = options.mode()
    if (!mode || passing) return true
    const block = () => {
      event.preventDefault()
      event.stopImmediatePropagation()
      return false
    }
    if (options.blocked()) return block()
    if (mode === "again" || remote) {
      if (state.value === "armed") {
        reset()
        sound.play("confirm")
        return true
      }
      // The button turns into "Confirm?": a light detent says it did.
      sound.play("tick")
      arm()
      return block()
    }
    // hold: a click is only ever the release of a press, which the hold handles.
    if (performance.now() < swallowUntil || state.value !== "idle") {
      swallowUntil = 0
      return block()
    }
    nudge()
    return block()
  }

  function startHold() {
    if (options.mode() !== "hold" || options.blocked() || state.value === "done") return
    state.value = "holding"
    after(options.holdMs(), () => {
      state.value = "done"
      swallowUntil = performance.now() + RELEASE_CLICK_MS
      sound.play("confirm")
      pass()
      after(DONE_MS, reset)
    })
  }

  function stopHold() {
    if (state.value !== "holding") return
    reset()
    // The release that ends a short hold makes a click; it is the hold's, not a nudge's.
    swallowUntil = performance.now() + RELEASE_CLICK_MS
    nudge()
  }

  const handlers: ConfirmPress["handlers"] = {
    onPointerdown(event) {
      if (event.button !== 0 || !event.isPrimary) return
      startHold()
    },
    onPointerup: () => stopHold(),
    onPointerleave: () => stopHold(),
    onPointercancel() {
      if (state.value !== "holding") return
      // The browser took the touch (a scroll): no click follows, nothing to say.
      reset()
    },
    onKeydown(event) {
      const mode = options.mode()
      if (event.key === "Escape" && state.value === "armed") {
        event.preventDefault()
        reset()
        return
      }
      if (mode !== "hold" || !PRESS_KEYS.has(event.key)) return
      // The native button would click on Enter's keydown and Space's keyup.
      event.preventDefault()
      if (!event.repeat) startHold()
    },
    onKeyup(event) {
      if (options.mode() !== "hold" || !PRESS_KEYS.has(event.key)) return
      event.preventDefault()
      stopHold()
    },
    onFocusout() {
      if (state.value === "armed") reset()
    },
    onContextmenu(event) {
      // A finger held on the button is a hold, not a request for the system menu.
      if (state.value === "holding") event.preventDefault()
    },
  }

  onBeforeUnmount(clearTimer)

  return { state, nudged, guard, handlers, reset }
}
