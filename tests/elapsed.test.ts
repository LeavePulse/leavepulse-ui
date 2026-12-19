import { expect, test } from "bun:test"
import { effectScope, ref } from "vue"
import { elapsedAt, useElapsed } from "../src/composables/useElapsed"

test("elapsedAt counts from the start and says when the wait goes stale", () => {
  expect(elapsedAt(1000, 4000)).toEqual({ ms: 3000, stale: false, staleIn: Number.POSITIVE_INFINITY, started: true })
  expect(elapsedAt(1000, 4000, 5000)).toEqual({ ms: 3000, stale: false, staleIn: 2000, started: true })
  expect(elapsedAt(1000, 7000, 5000)).toEqual({ ms: 6000, stale: true, staleIn: 0, started: true })
  expect(elapsedAt(5000, 4000).ms).toBe(0)
  expect(elapsedAt(null, 4000)).toEqual({ ms: 0, stale: false, staleIn: Number.POSITIVE_INFINITY, started: false })
  expect(elapsedAt(new Date(1000).toISOString(), 3500).ms).toBe(2500)
})

test("useElapsed labels the wait in units by default and follows its start", () => {
  const scope = effectScope()
  scope.run(() => {
    const since = ref<number | null>(Date.now() - 72_000)
    const wait = useElapsed(since, { stale: 60_000, active: false })
    expect(wait.label.value).toBe("1m 12s")
    expect(wait.stale.value).toBe(true)
    const clock = useElapsed(since, { format: "clock", active: false })
    expect(clock.label.value).toBe("1:12")
    since.value = null
    expect(wait.label.value).toBe("")
    expect(wait.stale.value).toBe(false)
    expect(wait.ms.value).toBe(0)
  })
  scope.stop()
})

test("useElapsed takes its own unit suffixes", () => {
  const scope = effectScope()
  scope.run(() => {
    const wait = useElapsed(Date.now() - 3_725_000, { active: false, labels: { h: " h", m: " min" } })
    expect(wait.label.value).toBe("1 h 2 min")
  })
  scope.stop()
})
