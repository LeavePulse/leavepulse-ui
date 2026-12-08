import { describe, expect, test } from "bun:test"
import { createTaskStore } from "../src/composables/useBackgroundTasks"

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

describe("task store", () => {
  test("a task goes through phases and finishes; finished ones leave after keepDone", async () => {
    const store = createTaskStore({ keepDone: 5 })
    const task = store.begin("Import", { phase: "Reading" })
    expect(store.active.value).toBe(1)
    task.update({ phase: "Copying", detail: "3 of 9" })
    expect(store.items[0]!.phase).toBe("Copying")
    task.done()
    expect(store.items[0]!.status).toBe("done")
    expect(store.active.value).toBe(0)
    await new Promise((resolve) => setTimeout(resolve, 15))
    expect(store.items.length).toBe(0)
  })

  test("cancel calls the task's own cancel and marks it canceled, then retry runs it again", async () => {
    const store = createTaskStore()
    let canceled = 0
    let retried = 0
    const task = store.begin("Backup", {
      cancel: () => canceled++,
      retry: (again) => { retried++; again.done() },
    })
    expect(store.items[0]!.cancelable).toBe(true)
    store.cancel(task.id)
    expect(canceled).toBe(1)
    expect(store.items[0]!.status).toBe("canceled")
    expect(store.items[0]!.retryable).toBe(true)
    store.retry(task.id)
    await tick()
    expect(retried).toBe(1)
    expect(store.items[0]!.status).toBe("done")
  })

  test("run fails the task with the error's message and keeps it until removed", async () => {
    const store = createTaskStore({ keepDone: 1 })
    await expect(store.run("Sync", async () => { throw new Error("Disk is full") })).rejects.toThrow("Disk is full")
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(store.items[0]!.status).toBe("failed")
    expect(store.items[0]!.error).toBe("Disk is full")
    store.remove(store.items[0]!.id)
    expect(store.items.length).toBe(0)
  })

  test("a settled task ignores late updates", () => {
    const store = createTaskStore()
    const task = store.begin("Job")
    task.fail("no")
    task.update({ phase: "late" })
    task.done()
    expect(store.items[0]!.status).toBe("failed")
    expect(store.items[0]!.phase).toBeUndefined()
  })

  test("an own id returns the running task instead of a second one, and replaces a finished one", () => {
    const store = createTaskStore()
    const first = store.begin("Import", { id: "instance:a" })
    const again = store.begin("Import", { id: "instance:a" })
    expect(again.id).toBe(first.id)
    expect(store.items.length).toBe(1)
    expect(store.get("instance:a")?.status).toBe("running")
    first.fail("no")
    store.begin("Import", { id: "instance:a" })
    expect(store.items.length).toBe(1)
    expect(store.get("instance:a")?.status).toBe("running")
  })
})
