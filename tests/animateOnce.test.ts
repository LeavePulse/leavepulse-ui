import { expect, test } from "bun:test"
import { animateOnce, cancelRunning } from "../src/composables/animateOnce"

class FakeAnimation {
  cancelled = false
  private settle!: { resolve: () => void; reject: (e: Error) => void }
  finished = new Promise<void>((resolve, reject) => (this.settle = { resolve, reject }))
  finish() {
    this.settle.resolve()
  }
  cancel() {
    this.cancelled = true
    this.settle.reject(new Error("AbortError"))
  }
}

function fakeElement() {
  const made: FakeAnimation[] = []
  const el = { animate: () => made[made.push(new FakeAnimation()) - 1] } as unknown as Element
  return { el, made }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

test("a finished run is cancelled so the engine can drop it", async () => {
  const { el, made } = fakeElement()
  animateOnce(el, [], { duration: 10 })
  made[0].finish()
  await tick()
  expect(made[0].cancelled).toBe(true)
})

test("the caller's own finished handler runs before the cancel", async () => {
  const { el, made } = fakeElement()
  let seenCancelled: boolean | undefined
  animateOnce(el, [], { duration: 10, fill: "forwards" }).finished.then(() => (seenCancelled = made[0].cancelled))
  made[0].finish()
  await tick()
  expect(seenCancelled).toBe(false)
  expect(made[0].cancelled).toBe(true)
})

test("a new run replaces the one still going on the same slot only", async () => {
  const { el, made } = fakeElement()
  animateOnce(el, [], { duration: 10 }, "glide")
  animateOnce(el, [], { duration: 10 }, "fade")
  animateOnce(el, [], { duration: 10 }, "glide")
  await tick()
  expect(made.map((a) => a.cancelled)).toEqual([true, false, false])
  cancelRunning(el, "fade")
  expect(made[1].cancelled).toBe(true)
})
