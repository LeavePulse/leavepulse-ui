import { watch } from "vue"
import { lpIdle } from "./idle"

/*
 * The kit's loops that run with nobody acting: one shared animation frame for
 * everything that follows something on screen (a hint dot over a control,
 * a tour's hole, glass panels), and timers for everything that checks now and
 * then. Both stop while the window is idle (composables/idle.ts): an endless
 * requestAnimationFrame keeps a desktop window waking 60 times a second even
 * when the frame does nothing. One-off frames (wait for layout, animate to a
 * target) do not belong here.
 */
type FrameCallback = (now: number) => void

const frames = new Set<FrameCallback>()
let handle = 0
let following = false

function run(now: number) {
  handle = 0
  for (const fn of [...frames]) if (frames.has(fn)) fn(now)
  schedule()
}

function schedule() {
  if (handle || !frames.size || lpIdle() || typeof requestAnimationFrame === "undefined") return
  handle = requestAnimationFrame(run)
}

function halt() {
  if (handle) cancelAnimationFrame(handle)
  handle = 0
}

function followIdle() {
  if (following) return
  following = true
  watch(lpIdle, (idle) => (idle ? halt() : schedule()))
}

/**
 * Call `fn` on every animation frame until the returned function is called.
 * Frames stop while the window is idle and pick up again when it wakes. All
 * callers share one requestAnimationFrame.
 */
export function lpFrame(fn: FrameCallback): () => void {
  followIdle()
  frames.add(fn)
  schedule()
  return () => {
    frames.delete(fn)
    if (!frames.size) halt()
  }
}

export interface LpEveryOptions {
  /**
   * While the window is idle: `stop` (default) waits for it to wake, `run`
   * keeps the pace, a number runs at that slower interval in ms.
   */
  whenIdle?: "stop" | "run" | number
}

/** Call `fn` every `ms` until the returned function is called; see `whenIdle`. */
export function lpEvery(ms: number, fn: () => void, options: LpEveryOptions = {}): () => void {
  const whenIdle = options.whenIdle ?? "stop"
  let timer: ReturnType<typeof setInterval> | undefined
  const arm = () => {
    clearInterval(timer)
    timer = undefined
    const step = !lpIdle() || whenIdle === "run" ? ms : typeof whenIdle === "number" ? Math.max(ms, whenIdle) : 0
    if (step > 0) timer = setInterval(fn, step)
  }
  const stopWatching = whenIdle === "run" ? () => {} : watch(lpIdle, arm)
  arm()
  return () => {
    stopWatching()
    clearInterval(timer)
    timer = undefined
  }
}

export interface LpFollow {
  /** Back to every frame: something may be moving (a scroll, a resize, a mutation). */
  wake: () => void
  stop: () => void
}

/**
 * Keep something placed over a thing that can move: `measure` places it and
 * says whether anything changed. Every frame while it changes, then, after
 * half a second of no change, a look four times a second, back to every frame
 * on the first change or on `wake()`. A still page costs four light checks a
 * second instead of sixty; nothing at all while the window is idle.
 */
export function lpFollow(measure: () => boolean, options: { stillFrames?: number; slowMs?: number } = {}): LpFollow {
  const stillFrames = options.stillFrames ?? 30
  const slowMs = options.slowMs ?? 250
  let stopFrames: (() => void) | undefined
  let stopSlow: (() => void) | undefined
  let still = 0
  const settle = () => {
    stopFrames?.()
    stopFrames = undefined
    stopSlow ??= lpEvery(slowMs, () => {
      if (measure() && stopSlow) wake()
    })
  }
  const wake = () => {
    still = 0
    stopSlow?.()
    stopSlow = undefined
    stopFrames ??= lpFrame(() => {
      const moved = measure()
      // `measure` may have stopped the follower (nothing left to follow).
      if (!stopFrames) return
      if (moved) still = 0
      else if (++still > stillFrames) settle()
    })
  }
  const stop = () => {
    stopFrames?.()
    stopSlow?.()
    stopFrames = stopSlow = undefined
  }
  return { wake, stop }
}
