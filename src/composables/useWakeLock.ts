import { getCurrentScope, onScopeDispose, toValue, watch, type MaybeRefOrGetter } from "vue"

/**
 * Keeps the screen from going dark while `active`: words being sung, a recipe,
 * a boarding pass.
 *
 *   useWakeLock(() => playing.value)
 *
 * The browser takes the lock back when the tab is hidden; it is asked for again
 * when the tab returns. Where there is no such thing, or it is refused (a low
 * battery, no permission), nothing happens and nothing is said.
 */
export function useWakeLock(active: MaybeRefOrGetter<boolean>): void {
  if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return
  let lock: WakeLockSentinel | null = null
  let asking = false
  const wanted = () => toValue(active) && document.visibilityState === "visible" && !stopped
  let stopped = false

  async function sync() {
    if (!wanted()) {
      const held = lock
      lock = null
      return void held?.release().catch(() => {})
    }
    if (asking || (lock && !lock.released)) return
    asking = true
    try {
      lock = await navigator.wakeLock.request("screen")
    } catch {
      lock = null
    }
    asking = false
    // It may have stopped being needed while the browser thought about it.
    if (lock && !wanted()) void sync()
  }

  watch(() => toValue(active), () => void sync(), { immediate: true })
  const onVisible = () => void sync()
  document.addEventListener("visibilitychange", onVisible)
  if (getCurrentScope())
    onScopeDispose(() => {
      stopped = true
      document.removeEventListener("visibilitychange", onVisible)
      void sync()
    })
}
