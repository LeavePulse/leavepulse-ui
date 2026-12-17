import { computed, readonly, shallowRef, type Ref } from "vue"

/*
 * "Is anyone looking at this window?" One answer for the whole kit.
 *
 * A browser stops painting a hidden tab by itself, but a desktop shell does
 * not: WebKitGTK on Wayland keeps a minimised or unfocused window `visible`
 * and runs every endless animation at the frame rate, about 4% of a core and
 * 450 wakeups a second for one 8px pulse. The page cannot tell, so the shell
 * says it: a reason is switched on and off, and idle is any reason being on.
 *
 * - `hidden`: the document is hidden. Tracked here, from `visibilitychange`.
 * - `blur`: the window lost focus. Given by an adapter (`bindTauriIdle`,
 *   `bindWindowIdle`), 1.5 s after the focus left so switching windows does not
 *   flicker, and dropped at once when it comes back.
 * - `minimized`: the window is minimised (an adapter, at once).
 * - `user`: the app's own power saving switch.
 *
 * What idle does: `html[data-lp-idle]` lists the reasons, and CSS pauses what
 * is marked `data-lp-ambient` (decorative loops). `hidden` and `minimized`
 * pause every animation, loaders of real work too: nobody can see them.
 * `useInView`, `lpFrame` and `lpEvery` stop, and the sound engine sleeps.
 *
 * Not `useIdle` (useEnvironment.ts): that one is a person not touching the
 * page for minutes; this is the window itself out of sight or out of focus.
 */
export type LpIdleReason = "hidden" | "blur" | "minimized" | "user"

/** How long a window stays out of focus before it counts as idle. */
export const LP_IDLE_BLUR_DELAY_MS = 1500

const reasons = shallowRef<ReadonlySet<LpIdleReason>>(new Set())
const idle = computed(() => reasons.value.size > 0)
const unseen = computed(() => reasons.value.has("hidden") || reasons.value.has("minimized"))
let watching = false

function paint() {
  if (typeof document === "undefined") return
  const root = document.documentElement
  if (reasons.value.size) root.setAttribute("data-lp-idle", [...reasons.value].sort().join(" "))
  else root.removeAttribute("data-lp-idle")
}

/** Switch one reason on or off. Idle is any reason on. */
export function setLpIdle(reason: LpIdleReason, on: boolean): void {
  if (reasons.value.has(reason) === on) return
  const next = new Set(reasons.value)
  if (on) next.add(reason)
  else next.delete(reason)
  reasons.value = next
  paint()
}

function onVisibility() {
  setLpIdle("hidden", document.visibilityState === "hidden")
}

/* The kit follows the page's visibility as soon as anything asks about idle. */
export function watchLpVisibility(): void {
  if (watching || typeof document === "undefined") return
  watching = true
  document.addEventListener("visibilitychange", onVisibility)
  onVisibility()
}

/** True while any reason is on. Reactive. */
export function lpIdle(): boolean {
  watchLpVisibility()
  return idle.value
}

/** True while nobody can see the window at all (hidden or minimised). Reactive. */
export function lpUnseen(): boolean {
  watchLpVisibility()
  return unseen.value
}

export interface UseLpIdle {
  /** Any reason on. */
  idle: Readonly<Ref<boolean>>
  /** The reasons on right now. */
  reasons: Readonly<Ref<ReadonlySet<LpIdleReason>>>
  /** Switch a reason, typically `user` for a power saving setting. */
  setIdle: (reason: LpIdleReason, on: boolean) => void
}

export function useLpIdle(): UseLpIdle {
  watchLpVisibility()
  return { idle: readonly(idle), reasons: readonly(reasons) as Readonly<Ref<ReadonlySet<LpIdleReason>>>, setIdle: setLpIdle }
}

/** How often a window marked unfocused checks whether it has the focus back after all. */
export const LP_IDLE_FOCUS_CHECK_MS = 2000
const INPUT = ["pointerdown", "pointermove", "keydown", "wheel"] as const

/*
 * Focus that leaves for longer than the delay counts; any return is at once.
 * Idle must never stick when a focus event goes missing (a shell that does
 * not send one, a dialog of the system in between), so three more ways back:
 * any input in the document (someone is plainly here; if the window still
 * lacks the focus, the delay starts over), the page becoming visible, and,
 * while `blur` is on, a look at `document.hasFocus()` every 2 s.
 */
function focusFollower() {
  let timer: ReturnType<typeof setTimeout> | undefined
  let check: ReturnType<typeof setInterval> | undefined
  const hasFocus = () => typeof document !== "undefined" && document.hasFocus()
  const away = () => {
    clearInterval(check)
    check = undefined
    setLpIdle("blur", true)
    check = setInterval(() => hasFocus() && focused(true), LP_IDLE_FOCUS_CHECK_MS)
  }
  function focused(on: boolean) {
    clearTimeout(timer)
    timer = undefined
    if (on) {
      clearInterval(check)
      check = undefined
      setLpIdle("blur", false)
    } else timer = setTimeout(away, LP_IDLE_BLUR_DELAY_MS)
  }
  const onInput = () => {
    if (!reasons.value.has("blur") && !timer) return
    focused(true)
    if (!hasFocus()) focused(false)
  }
  const onVisible = () => document.visibilityState === "visible" && hasFocus() && focused(true)
  if (typeof document !== "undefined") {
    for (const type of INPUT) document.addEventListener(type, onInput, { capture: true, passive: true })
    document.addEventListener("visibilitychange", onVisible)
  }
  return {
    focused,
    stop() {
      clearTimeout(timer)
      clearInterval(check)
      timer = check = undefined
      if (typeof document !== "undefined") {
        for (const type of INPUT) document.removeEventListener(type, onInput, { capture: true })
        document.removeEventListener("visibilitychange", onVisible)
      }
      setLpIdle("blur", false)
    },
  }
}

/**
 * Follow a browser window's focus: idle 1.5 s after it loses focus. Returns a
 * function that stops following (and drops `blur`).
 */
export function bindWindowIdle(win: Window | undefined = typeof window === "undefined" ? undefined : window): () => void {
  watchLpVisibility()
  if (!win) return () => {}
  const focus = focusFollower()
  const onFocus = () => focus.focused(true)
  const onBlur = () => focus.focused(false)
  win.addEventListener("focus", onFocus)
  win.addEventListener("blur", onBlur)
  if (!win.document.hasFocus()) onBlur()
  return () => {
    win.removeEventListener("focus", onFocus)
    win.removeEventListener("blur", onBlur)
    focus.stop()
  }
}

/**
 * The parts of a Tauri window this reads (`getCurrentWindow()` from
 * `@tauri-apps/api/window` fits as it is; the kit does not depend on it).
 */
export interface TauriIdleWindow {
  onFocusChanged(handler: (event: { payload: boolean }) => void): Promise<() => void>
  onResized?(handler: (event: unknown) => void): Promise<() => void>
  isMinimized?(): Promise<boolean>
  isFocused?(): Promise<boolean>
}

/**
 * Follow a Tauri window: idle 1.5 s after it loses focus and at once while it
 * is minimised. Hiding the window hides the document, which the kit already
 * follows. Without a Tauri window (a plain browser build) this follows the
 * browser window instead. Returns a function that stops following.
 *
 *   bindTauriIdle(getCurrentWindow())
 */
export function bindTauriIdle(win: TauriIdleWindow | null | undefined): () => void {
  if (!win) return bindWindowIdle()
  watchLpVisibility()
  const focus = focusFollower()
  let stopped = false
  const unlisten: (() => void)[] = []
  const keep = (pending: Promise<() => void> | undefined) =>
    void pending?.then(
      (off) => (stopped ? off() : unlisten.push(off)),
      () => {},
    )
  const checkMinimized = () =>
    void win.isMinimized?.().then(
      (on) => !stopped && setLpIdle("minimized", on),
      () => {},
    )
  keep(
    win.onFocusChanged(({ payload }) => {
      focus.focused(payload)
      checkMinimized()
    }),
  )
  keep(win.onResized?.(checkMinimized))
  void win.isFocused?.().then(
    (on) => !stopped && focus.focused(on),
    () => {},
  )
  checkMinimized()
  return () => {
    stopped = true
    for (const off of unlisten.splice(0)) off()
    focus.stop()
    setLpIdle("minimized", false)
  }
}
