import { effectScope, nextTick, type Ref } from "vue"
import { useKitStorage, usePersisted, type PersistedOptions } from "./usePersisted"

interface Shared {
  value: Ref<unknown>
  users: number
  stop: () => void
}
/* By the storage first: two apps on a page may keep theirs apart. */
const shared = new WeakMap<object, Map<string, Shared>>()

/**
 * `usePersisted` for several owners of one key: the same ref for everyone that
 * asks while one of them is alive, so a change is seen by all and nobody
 * writes over another. Without a key, and on a server, where a module outlives
 * a request, a ref of its own.
 */
export function sharedPersisted<T>(key: string | false, initial: T, options: PersistedOptions<T> = {}): { value: Ref<T>; release: () => void } {
  if (!key || typeof window === "undefined") return { value: usePersisted(key, initial, options), release: () => {} }
  const storage = options.storage ?? useKitStorage()
  let keys = shared.get(storage)
  if (!keys) shared.set(storage, (keys = new Map()))
  let one = keys.get(key)
  if (!one) {
    const scope = effectScope(true)
    const value = scope.run(() => usePersisted(key, initial, options))!
    one = { value, users: 0, stop: () => scope.stop() }
    keys.set(key, one)
  }
  const mine = one
  const all = keys
  mine.users++
  let held = true
  return {
    value: mine.value as Ref<T>,
    release() {
      if (!held) return
      held = false
      mine.users--
      // A tick later: a change made just before is written first, and an owner made in its place finds the ref alive.
      void nextTick(() => {
        if (mine.users || all.get(key) !== mine) return
        all.delete(key)
        mine.stop()
      })
    },
  }
}
