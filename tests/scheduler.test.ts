import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { nextTick } from "vue"
import { setLpIdle } from "../src/composables/idle"
import { lpEvery, lpFollow, lpFrame } from "../src/composables/scheduler"

const g = globalThis as unknown as { requestAnimationFrame: (fn: (now: number) => void) => number; cancelAnimationFrame: (id: number) => void }
let asked = 0
const names = ["requestAnimationFrame", "cancelAnimationFrame"] as const
const before = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name))
beforeAll(() => {
  g.requestAnimationFrame = (fn) => {
    asked++
    return setTimeout(() => fn(performance.now()), 4) as unknown as number
  }
  g.cancelAnimationFrame = (id) => clearTimeout(id)
})
afterAll(() => names.forEach((name, i) => (before[i] ? Object.defineProperty(globalThis, name, before[i]) : Reflect.deleteProperty(globalThis, name))))

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe("lpFrame", () => {
  test("callers share one frame, and the frame stops with the last caller", async () => {
    let a = 0
    let b = 0
    const stopA = lpFrame(() => a++)
    const stopB = lpFrame(() => b++)
    await wait(60)
    expect(a).toBeGreaterThan(3)
    expect(Math.abs(a - b)).toBeLessThanOrEqual(1)
    const before = asked
    await wait(40)
    expect(asked - before).toBeLessThanOrEqual(Math.max(a, b))
    stopA()
    stopB()
    const after = asked
    await wait(40)
    expect(asked).toBe(after)
  })

  test("frames stop while idle and resume when it wakes", async () => {
    let n = 0
    const stop = lpFrame(() => n++)
    await wait(30)
    setLpIdle("user", true)
    await nextTick()
    const held = n
    const quiet = asked
    await wait(50)
    expect(n).toBe(held)
    expect(asked).toBe(quiet)
    setLpIdle("user", false)
    await nextTick()
    await wait(30)
    expect(n).toBeGreaterThan(held)
    stop()
  })
})

describe("lpEvery", () => {
  test("ticks, stops while idle by default, and keeps going with whenIdle run", async () => {
    let stopping = 0
    let running = 0
    const stopA = lpEvery(10, () => stopping++)
    const stopB = lpEvery(10, () => running++, { whenIdle: "run" })
    await wait(55)
    expect(stopping).toBeGreaterThan(2)
    setLpIdle("user", true)
    await nextTick()
    const held = stopping
    const ran = running
    await wait(55)
    expect(stopping).toBe(held)
    expect(running).toBeGreaterThan(ran + 2)
    setLpIdle("user", false)
    await nextTick()
    await wait(35)
    expect(stopping).toBeGreaterThan(held)
    stopA()
    stopB()
  })

  test("a number for whenIdle slows the pace while idle", async () => {
    let n = 0
    setLpIdle("user", true)
    await nextTick()
    const stop = lpEvery(5, () => n++, { whenIdle: 40 })
    await wait(100)
    expect(n).toBeGreaterThanOrEqual(1)
    expect(n).toBeLessThanOrEqual(3)
    stop()
    setLpIdle("user", false)
  })
})

describe("lpFollow", () => {
  test("every frame while it moves, then slow looks, and a change in a slow look goes back to frames", async () => {
    let moving = true
    let looks = 0
    const follow = lpFollow(() => (looks++, moving), { stillFrames: 3, slowMs: 30 })
    // Counted in frames, not in time: a busy machine draws fewer, and each of them is a look.
    const start = asked
    follow.wake()
    await wait(40)
    expect(asked - start).toBeGreaterThan(1)
    expect(Math.abs(looks - (asked - start))).toBeLessThanOrEqual(1)
    moving = false
    await wait(60)
    const settled = looks
    await wait(70)
    expect(looks - settled).toBeLessThanOrEqual(3)
    moving = true
    const still = asked
    await wait(60)
    expect(asked - still).toBeGreaterThan(1)
    follow.stop()
    const stopped = looks
    await wait(60)
    expect(looks).toBe(stopped)
  })
})
