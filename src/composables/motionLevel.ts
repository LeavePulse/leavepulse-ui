import { onScopeDispose, shallowReactive, watch } from "vue"

/*
 * How much the page moves, when the app says so (`lpConfig({ motion })`) rather
 * than the device. The level and the pace live here, for everything driven by
 * script; the stylesheets are motionSheets.ts, loaded only once an app asks
 * for something the device does not decide. docs/flex.md, 2.
 */
export type MotionLevel = "system" | "full" | "calm" | "off"
export type MotionSetting = MotionLevel | { level?: MotionLevel; speed?: number }

export interface MotionState {
  level: MotionLevel
  /** 2 is twice as fast. */
  speed: number
}

interface MotionStore {
  state: MotionState
  /* Everyone who set it, the last one deciding: an app's install, then an LpApp. */
  sources: Map<symbol, MotionState>
  /* The documents kept in step: the page, each LpFrame. */
  documents: Set<Document>
  sync?: () => void
}

/* On a global symbol, as the toast queue: two copies of this module must agree. */
const KEY = Symbol.for("@leavepulse/ui:motion")
const store: MotionStore = ((globalThis as Record<symbol, MotionStore | undefined>)[KEY] ??= {
  state: shallowReactive<MotionState>({ level: "system", speed: 1 }),
  sources: new Map(),
  documents: new Set(),
})

/** What the app decided about reduced motion; undefined leaves it to the device. */
export const forcedReduced = (): boolean | undefined =>
  store.state.level === "system" ? undefined : store.state.level !== "full"

/** A time written out in script, at the app's pace. Tokens read from CSS already carry it. */
export const paced = (ms: number): number => ms / store.state.speed

/** The pace itself, for a spring. */
export const motionSpeed = (): number => store.state.speed

function read(setting: MotionSetting): MotionState {
  const { level = "system", speed = 1 } = typeof setting === "string" ? { level: setting } : setting
  return { level, speed: Number.isFinite(speed) && speed > 0 ? Math.min(10, Math.max(0.1, speed)) : 1 }
}

function settle() {
  const { level, speed } = [...store.sources.values()].at(-1) ?? { level: "system", speed: 1 }
  Object.assign(store.state, { level, speed })
  if (store.sync) store.sync()
  else if (level !== "system" || speed !== 1)
    void import("./motionSheets").then(({ syncSheets }) => {
      store.sync = () => syncSheets(store.state, store.documents)
      store.sync()
    })
}

/** Follow the app's setting for as long as the calling scope lives. Browser only. */
export function useMotionSetting(setting: () => MotionSetting | undefined): void {
  const source = Symbol()
  const wanted = () => {
    const value = setting()
    return value === undefined ? undefined : read(value)
  }
  watch(
    wanted,
    (value) => {
      if (value) store.sources.set(source, value)
      else if (!store.sources.delete(source)) return
      store.documents.add(document)
      settle()
    },
    { immediate: true, flush: "sync" },
  )
  onScopeDispose(() => store.sources.delete(source) && settle(), true)
}

/** Keep another document's stylesheets in step (LpFrame). Returns the way to stop. */
export function followMotion(doc: Document): () => void {
  store.documents.add(doc)
  store.sync?.()
  return () => {
    store.documents.delete(doc)
    store.sync?.()
  }
}
