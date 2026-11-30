import { describe, expect, test } from "bun:test"
import { effectScope, nextTick } from "vue"
import { useUploadQueue } from "../src/composables/useUploadQueue"

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms))

describe("useUploadQueue", () => {
  test("an upload that finishes after its cancel stays canceled and frees its slot", async () => {
    const scope = effectScope()
    const q = scope.run(() =>
      useUploadQueue({
        concurrency: 1,
        // Ignores the signal on purpose: resolves 20 ms later whatever happens.
        upload: () => new Promise((r) => setTimeout(r, 20)),
      }),
    )!
    q.add([new File(["a"], "a.txt"), new File(["b"], "b.txt")])
    expect(q.items[0]!.status).toBe("uploading")
    q.cancel(q.items[0]!.id)
    await tick(40)
    expect(q.items[0]!.status).toBe("canceled")
    expect(q.items[1]!.status).not.toBe("queued")
    scope.stop()
  })

  test("an entry without a file fails instead of spinning the queue", async () => {
    const scope = effectScope()
    const q = scope.run(() => useUploadQueue({ upload: async () => null }))!
    q.items.push({ id: "restored", name: "old.zip", size: 10, loaded: 0, status: "queued" })
    q.add([new File(["x"], "x.txt")])
    await nextTick()
    expect(q.items[0]!.status).toBe("error")
    await tick(10)
    expect(q.items[1]!.status).toBe("done")
    scope.stop()
  })

  test("removeDoneAfter timers die with the scope", async () => {
    const scope = effectScope()
    const q = scope.run(() => useUploadQueue({ upload: async () => null, removeDoneAfter: 30 }))!
    q.add([new File(["x"], "x.txt")])
    await tick(5)
    expect(q.items[0]!.status).toBe("done")
    scope.stop()
    await tick(50)
    expect(q.items).toHaveLength(1)
  })
})
