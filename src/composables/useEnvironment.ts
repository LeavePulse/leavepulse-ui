import { getCurrentScope, onScopeDispose, readonly, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from "vue"

/*
 * What the page around the app is doing: is the tab in view, is there a
 * network, has the person stepped away. A panel polls less in a hidden tab,
 * says so when it is offline, locks an admin session left idle. Each is a
 * readonly ref kept up to date for as long as the calling scope lives, and
 * each reads `false`-ish safely during a server render.
 */

const hasWindow = () => typeof window !== "undefined" && typeof document !== "undefined"
const cleanup = (fn: () => void) => {
  if (getCurrentScope()) onScopeDispose(fn)
}

/** Whether the tab is visible (not minimised, not a background tab). */
export function useDocumentVisible(): Readonly<Ref<boolean>> {
  const visible = ref(hasWindow() ? document.visibilityState !== "hidden" : true)
  if (hasWindow()) {
    const update = () => (visible.value = document.visibilityState !== "hidden")
    document.addEventListener("visibilitychange", update)
    cleanup(() => document.removeEventListener("visibilitychange", update))
  }
  return readonly(visible)
}

/** Whether the browser has a network (navigator.onLine): an offline banner, a paused sync. */
export function useOnline(): Readonly<Ref<boolean>> {
  const online = ref(hasWindow() ? navigator.onLine !== false : true)
  if (hasWindow()) {
    const up = () => (online.value = true)
    const down = () => (online.value = false)
    window.addEventListener("online", up)
    window.addEventListener("offline", down)
    cleanup(() => {
      window.removeEventListener("online", up)
      window.removeEventListener("offline", down)
    })
  }
  return readonly(online)
}

const ACTIVITY = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "focus"] as const

/**
 * Whether nobody has touched the page for `timeout` ms (default 5 minutes):
 * dim a live view, warn before a session locks, mark someone away. Any
 * pointer, key, wheel or touch resets it, as does coming back to the tab.
 */
export function useIdle(timeout: MaybeRefOrGetter<number> = 5 * 60_000): { idle: Readonly<Ref<boolean>>; lastActive: Readonly<Ref<number>>; reset: () => void } {
  const idle = ref(false)
  const lastActive = ref(Date.now())
  let timer: ReturnType<typeof setTimeout> | undefined
  const arm = () => {
    clearTimeout(timer)
    timer = setTimeout(() => (idle.value = true), toValue(timeout))
  }
  let throttled = 0
  const reset = () => {
    const now = Date.now()
    lastActive.value = now
    idle.value = false
    // A mouse sends hundreds of moves a second; re-arming once a second is plenty.
    if (now - throttled < 1000 && timer) return
    throttled = now
    arm()
  }
  if (hasWindow()) {
    for (const type of ACTIVITY) window.addEventListener(type, reset, { passive: true, capture: true })
    const onVisible = () => document.visibilityState === "visible" && reset()
    document.addEventListener("visibilitychange", onVisible)
    arm()
    watch(() => toValue(timeout), arm)
    cleanup(() => {
      clearTimeout(timer)
      for (const type of ACTIVITY) window.removeEventListener(type, reset, { capture: true })
      document.removeEventListener("visibilitychange", onVisible)
    })
  }
  return { idle: readonly(idle), lastActive: readonly(lastActive), reset }
}

/**
 * The tab's title, with a count in front when there is one: "(3) Console ·
 * LeavePulse". The title the page had comes back when the scope ends.
 */
export function useDocumentTitle(title: MaybeRefOrGetter<string | undefined>, count?: MaybeRefOrGetter<number | undefined>): void {
  if (!hasWindow()) return
  const original = document.title
  watch(
    () => [toValue(title), toValue(count)] as const,
    ([t, n]) => {
      const base = t ?? original
      document.title = n ? `(${n > 99 ? "99+" : n}) ${base}` : base
    },
    { immediate: true },
  )
  cleanup(() => (document.title = original))
}

export interface PollingOptions {
  /** Between runs, ms. */
  interval: MaybeRefOrGetter<number>
  /** Keep polling in a hidden tab (off: it pauses, and runs once on coming back). */
  whenHidden?: boolean
  /** Keep polling offline (off: it pauses, and runs once when the network returns). */
  whenOffline?: boolean
  /** Start at once (default) or wait for `resume()`. */
  immediate?: boolean
  /** After a failure the wait doubles, up to this many times the interval. */
  maxBackoff?: number
}

/**
 * Run `task` every `interval` ms, the way a panel widget should: paused in a
 * hidden tab and offline (catching up once on return), never two runs at
 * once, backing off after failures, and cancelled through the AbortSignal it
 * is given when the scope ends or `pause()` is called.
 *
 *   const { data, error, loading, refresh } = usePolling((signal) => api.status(id, { signal }), { interval: 5000 })
 */
export function usePolling<T>(task: (signal: AbortSignal) => Promise<T> | T, options: PollingOptions) {
  const data = ref<T>() as Ref<T | undefined>
  const error = ref<unknown>(null)
  const loading = ref(false)
  const active = ref(options.immediate !== false)
  const updatedAt = ref<number | null>(null)
  const visible = useDocumentVisible()
  const online = useOnline()
  let timer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined
  let failures = 0
  let missed = false
  /* Set when the owning scope ends: an aborted run finishing afterwards must not schedule the next. */
  let disposed = false

  const allowed = () => !disposed && active.value && (options.whenHidden || visible.value) && (options.whenOffline || online.value)

  function schedule() {
    clearTimeout(timer)
    if (disposed || !active.value) return
    const factor = Math.min(2 ** failures, options.maxBackoff ?? 8)
    timer = setTimeout(tick, toValue(options.interval) * factor)
  }

  async function tick() {
    if (!allowed()) {
      missed = true
      return
    }
    if (loading.value) return
    // This run's own controller: a refresh that aborts it starts another, and
    // only the run still current may write the results or the state.
    const mine = new AbortController()
    controller = mine
    loading.value = true
    try {
      const value = await task(mine.signal)
      if (controller !== mine || mine.signal.aborted) return
      data.value = value
      error.value = null
      failures = 0
      updatedAt.value = Date.now()
    } catch (e) {
      if (controller !== mine || mine.signal.aborted) return
      error.value = e
      failures++
      return { failed: e }
    } finally {
      if (controller === mine) {
        loading.value = false
        controller = undefined
        schedule()
      }
    }
  }

  /**
   * Run now, whatever the timer says (a refresh button). The failure lands in
   * `error` as for any run; `{ throw: true }` also rejects with it, so a
   * "Retry" LpButton's `action` shows the failure itself.
   */
  async function refresh(options: { throw?: boolean } = {}): Promise<void> {
    clearTimeout(timer)
    controller?.abort()
    controller = undefined
    loading.value = false
    const outcome = await tick()
    if (options.throw && outcome) throw outcome.failed
  }
  function pause() {
    active.value = false
    clearTimeout(timer)
    controller?.abort()
    controller = undefined
    loading.value = false
  }
  function resume() {
    if (active.value) return
    active.value = true
    void refresh()
  }

  // Back in view or back online after a missed run: catch up at once.
  watch([visible, online], () => {
    if (missed && allowed()) {
      missed = false
      void refresh()
    }
  })
  watch(() => toValue(options.interval), schedule)

  if (active.value && hasWindow()) void tick()
  cleanup(() => {
    disposed = true
    clearTimeout(timer)
    controller?.abort()
  })

  return { data, error, loading: readonly(loading), active: readonly(active), updatedAt: readonly(updatedAt), refresh, pause, resume }
}
