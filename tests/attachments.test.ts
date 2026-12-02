import { describe, expect, test } from "bun:test"
import { createApp, effectScope, nextTick, ref } from "vue"
import { useAttachments } from "../src/composables/useAttachments"
import type { FileRejection } from "../src/composables/useFileDrop"

const file = (name: string) => new File([name], name, { type: "text/plain", lastModified: 1 })

/* useAttachments in an app's context and a scope of its own (no DOM here); its
   unmount hook has no component to land on, which Vue would warn about. */
function mount(limit: { value: number }) {
  const files = ref<File[]>([])
  const refused: FileRejection[] = []
  const overs: [number, number][] = []
  const max = ref(limit.value)
  const scope = effectScope()
  const warn = console.warn
  console.warn = () => {}
  const attach = createApp({}).runWithContext(() =>
    scope.run(() =>
      useAttachments(files, {
        maxFiles: max,
        onRejected: (list) => refused.push(...list),
        onOverLimit: (n, at) => overs.push([n, at]),
      }),
    ),
  )!
  console.warn = warn
  return { files, refused, overs, max, attach: () => attach, unmount: () => scope.stop() }
}

describe("useAttachments: maxFiles", () => {
  test("a file with no room left is refused with cause count, not dropped in silence", () => {
    const host = mount({ value: 2 })
    host.attach().add([file("a"), file("b"), file("c")])
    expect(host.files.value.map((f) => f.name)).toEqual(["a", "b"])
    expect(host.refused.map((r) => `${r.file.name}:${r.cause}`)).toEqual(["c:count"])
    expect(host.attach().full.value).toBe(true)
    host.attach().add([file("d")])
    expect(host.refused.map((r) => r.file.name)).toEqual(["c", "d"])
    host.unmount()
  })

  test("a file already attached is neither attached again nor refused", () => {
    const host = mount({ value: 1 })
    host.attach().add([file("a")])
    host.attach().add([file("a")])
    expect(host.files.value).toHaveLength(1)
    expect(host.refused).toHaveLength(0)
    host.unmount()
  })

  test("raised, more fit; lowered under the files, they stay and the extra are over, said once", async () => {
    const host = mount({ value: 2 })
    host.attach().add([file("a"), file("b")])
    host.max.value = 3
    await nextTick()
    expect(host.attach().full.value).toBe(false)
    host.attach().add([file("c")])
    expect(host.files.value).toHaveLength(3)
    host.max.value = 1
    await nextTick()
    expect(host.files.value).toHaveLength(3)
    expect(host.attach().over.value.map((f) => f.name)).toEqual(["b", "c"])
    expect(host.overs).toEqual([[2, 1]])
    host.attach().remove(host.files.value[2]!)
    await nextTick()
    expect(host.attach().over.value.map((f) => f.name)).toEqual(["b"])
    // Fewer over is not news.
    expect(host.overs).toEqual([[2, 1]])
    host.unmount()
  })
})
