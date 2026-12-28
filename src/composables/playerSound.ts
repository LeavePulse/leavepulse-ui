import { effectScope, nextTick, type Ref } from "vue"
import type { RepeatMode } from "./playerQueue"
import { useKitStorage, usePersisted } from "./usePersisted"

/** What a player remembers of how it sounds. */
export interface PlayerSettings {
  volume: number
  muted: boolean
  rate: number
  repeat: RepeatMode
  shuffle: boolean
}

const DEFAULTS: PlayerSettings = { volume: 1, muted: false, rate: 1, repeat: "off", shuffle: false }
const isSettings = (value: unknown): value is PlayerSettings => {
  const v = value as PlayerSettings | null
  return !!v && typeof v.volume === "number" && v.volume >= 0 && v.volume <= 1 && typeof v.muted === "boolean" && typeof v.rate === "number" && v.rate > 0 && ["off", "all", "one"].includes(v.repeat) && typeof v.shuffle === "boolean"
}

interface Shared {
  settings: Ref<PlayerSettings>
  users: number
  stop: () => void
}
/* By the storage first: two apps on a page may keep theirs apart. */
const shared = new WeakMap<object, Map<string, Shared>>()

/**
 * The settings under a name: the same ref for every player that asks while one
 * of them is alive, so a change is seen by all and nothing goes round. Without
 * a name, and on a server, where a module outlives a request, a ref of its own.
 */
export function sharedSound(name: string | false): { settings: Ref<PlayerSettings>; release: () => void } {
  if (!name || typeof window === "undefined") return { settings: usePersisted(name, DEFAULTS, { validate: isSettings }), release: () => {} }
  const storage = useKitStorage()
  let names = shared.get(storage)
  if (!names) shared.set(storage, (names = new Map()))
  let one = names.get(name)
  if (!one) {
    const scope = effectScope(true)
    const settings = scope.run(() => usePersisted(name, DEFAULTS, { validate: isSettings }))!
    one = { settings, users: 0, stop: () => scope.stop() }
    names.set(name, one)
  }
  const mine = one
  const all = names
  mine.users++
  let held = true
  return {
    settings: mine.settings,
    release() {
      if (!held) return
      held = false
      mine.users--
      // A tick later: a change made just before is written first, and a player made in its place finds the ref alive.
      void nextTick(() => {
        if (mine.users || all.get(name) !== mine) return
        all.delete(name)
        mine.stop()
      })
    },
  }
}
