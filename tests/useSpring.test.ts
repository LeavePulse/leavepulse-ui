import { describe, expect, test } from "bun:test"
import { releaseVelocity, springEasing, springOf, stepSpring } from "../src/composables/useSpring"

const run = (bounce: number, from = 0, to = 1, v0 = 0, seconds = 2) => {
  const s = springOf(bounce)
  let st = { x: from, v: v0 }
  let peak = from
  for (let t = 0; t < seconds; t += 0.004) {
    st = stepSpring(st, to, 0.004, s)
    peak = Math.max(peak, st.x)
  }
  return { end: st.x, overshoot: peak - to }
}

describe("springs", () => {
  test("bounce maps to the documented damping: 0 barely rings, 100 rings clearly", () => {
    const ratio = (b: number) => { const s = springOf(b); return s.damping / (2 * Math.sqrt(s.stiffness * s.mass)) }
    expect(ratio(0)).toBeCloseTo(0.85, 1)
    expect(ratio(50)).toBeCloseTo(0.41, 1)
    expect(ratio(100)).toBeCloseTo(0.2, 1)
    expect(run(0).overshoot).toBeLessThan(0.01)
    expect(run(100).overshoot).toBeGreaterThan(0.3)
  })
  test("it settles on the target, and a release velocity carries it further first", () => {
    expect(run(40).end).toBeCloseTo(1, 3)
    expect(run(40, 0, 1, 20).overshoot).toBeGreaterThan(run(40).overshoot)
  })
  test("release velocity reads the last stretch of the drag", () => {
    const samples = [{ t: 0, x: 0 }, { t: 100, x: 10 }, { t: 150, x: 30 }, { t: 166, x: 40 }]
    expect(releaseVelocity(samples)).toBeCloseTo(((40 - 10) / 66) * 1000, 0)
    expect(releaseVelocity([{ t: 0, x: 5 }])).toBe(0)
  })
})

describe("springEasing", () => {
  const points = (bounce: number) => springEasing(bounce).easing.slice(7, -1).split(",").map(Number)
  test("a linear() curve from 0 to 1 that rings as much as the spring does", () => {
    const p = points(40)
    expect(p[0]).toBe(0)
    expect(p[p.length - 1]).toBe(1)
    expect(Math.max(...p)).toBeGreaterThan(1.1)
    expect(Math.max(...points(0))).toBeLessThan(1.02)
  })
  test("lasts until it settles, a little over half a second at bounce 40", () => {
    const { duration } = springEasing(40)
    expect(duration).toBeGreaterThan(400)
    expect(duration).toBeLessThan(900)
  })
})
