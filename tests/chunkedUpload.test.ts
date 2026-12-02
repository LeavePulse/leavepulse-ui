import { describe, expect, test } from "bun:test"
import { effectScope } from "vue"
import { planChunks, resumeKey, resumeStore, runChunked, sha256Hex } from "../src/composables/chunkedUpload"
import type { KitStorage } from "../src/composables/useLpConfig"
import { useUploadQueue, type ChunkedTarget, type ChunkedUploadOptions, type UploadItem } from "../src/composables/useUploadQueue"

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms))
async function until(check: () => boolean, ms = 2000) {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error("timed out")
    await tick(2)
  }
}

/** A sessionStorage stand-in that survives a "reload" (a new queue on the same store). */
function memoryStorage(): KitStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return { data, get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k) }
}

class Unreachable extends Error {}
class Refused extends Error {}

/**
 * A server in memory: uploads by id with their stored chunks. `drop` makes the
 * next N puts of given indexes fail as a dropped connection.
 */
function fakeServer() {
  const uploads = new Map<string, { chunks: Map<number, Uint8Array>; hashes: Map<number, string>; size: number }>()
  const drops = new Map<number, number>()
  const puts: number[] = []
  let next = 0
  /** Puts of these indexes never answer: they end only when aborted. */
  const hang = new Set<number>()
  const hooks = { onPut: (_index: number) => {} }
  const log = { begins: [] as { resumeId?: string }[], finishes: [] as string[][] }
  const target: ChunkedTarget = {
    async begin(_file, meta) {
      log.begins.push({ resumeId: meta.resumeId })
      const known = meta.resumeId ? uploads.get(meta.resumeId) : undefined
      if (meta.resumeId && known) return { uploadId: meta.resumeId, confirmed: [...known.chunks.keys()] }
      const id = `u${++next}`
      uploads.set(id, { chunks: new Map(), hashes: new Map(), size: meta.size })
      return { uploadId: id, confirmed: [] }
    },
    async putChunk(id, index, bytes, sha, signal) {
      hooks.onPut(index)
      if (hang.has(index))
        await new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }))
      signal.throwIfAborted()
      const left = drops.get(index) ?? 0
      if (left > 0) {
        drops.set(index, left - 1)
        throw new Unreachable("connection reset")
      }
      expect(await sha256Hex(bytes)).toBe(sha)
      puts.push(index)
      const u = uploads.get(id)!
      u.chunks.set(index, bytes.slice())
      u.hashes.set(index, sha)
    },
    async finish(id, hashes) {
      log.finishes.push(hashes)
      const u = uploads.get(id)!
      hashes.forEach((h, i) => expect(u.hashes.get(i)).toBe(h))
      return { etag: `etag-${id}` }
    },
  }
  return {
    target,
    uploads,
    puts,
    log,
    drop: (index: number, times: number) => drops.set(index, times),
    hang,
    hooks,
  }
}

const bytesOf = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 7 + 3) % 251)
const fileOf = (n: number, name = "world.zip") => new File([bytesOf(n)], name, { lastModified: 1_700_000_000_000 })

function queueWith(chunked: ChunkedUploadOptions) {
  const scope = effectScope()
  const q = scope.run(() => useUploadQueue({ chunked }))!
  return { q, scope }
}
const finished = (i?: UploadItem) => !!i && (i.status === "done" || i.status === "error" || i.status === "canceled")

describe("planChunks", () => {
  test("slices by size, the last one shorter, an empty file one empty chunk", () => {
    expect(planChunks(10, 4)).toEqual([
      { index: 0, start: 0, end: 4 },
      { index: 1, start: 4, end: 8 },
      { index: 2, start: 8, end: 10 },
    ])
    expect(planChunks(8, 4)).toHaveLength(2)
    expect(planChunks(0, 4)).toEqual([{ index: 0, start: 0, end: 0 }])
    expect(planChunks(3 * (8 << 20))).toHaveLength(3)
  })

  test("sha256Hex is the lowercase hex digest", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
  })
})

describe("chunked uploads", () => {
  test("sends every chunk with its hash, finishes with the hashes in order and counts progress", async () => {
    const server = fakeServer()
    const storage = memoryStorage()
    const { q, scope } = queueWith({ target: server.target, chunkSize: 10, parallel: 3, storage })
    q.add([fileOf(95)])
    await until(() => finished(q.items[0]))
    const item = q.items[0]!
    expect(item.status).toBe("done")
    expect(item.chunks).toBe(10)
    expect(item.chunksDone).toBe(10)
    expect(item.resumed).toBe(0)
    expect(item.loaded).toBe(95)
    expect(item.result).toMatchObject({ uploadId: "u1", etag: "etag-u1", sent: 10, resumed: 0 })
    expect([...server.puts].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    const expected = await Promise.all(planChunks(95, 10).map((c) => sha256Hex(bytesOf(95).slice(c.start, c.end))))
    expect(server.log.finishes[0]).toEqual(expected)
    // Done: nothing kept to resume.
    expect(storage.data.size).toBe(0)
    expect(q.interrupted.value).toEqual([])
    scope.stop()
  })

  test("never runs more chunks at once than `parallel`", async () => {
    let now = 0
    let peak = 0
    const target: ChunkedTarget = {
      begin: async () => ({ uploadId: "x", confirmed: [] }),
      async putChunk() {
        peak = Math.max(peak, ++now)
        await tick(3)
        now--
      },
      finish: async () => ({}),
    }
    const { q, scope } = queueWith({ target, chunkSize: 4, parallel: 2, storage: memoryStorage() })
    q.add([fileOf(40)])
    await until(() => finished(q.items[0]))
    expect(q.items[0]!.status).toBe("done")
    expect(peak).toBe(2)
    scope.stop()
  })

  test("a dropped chunk is retried with backoff and the row says it is reconnecting meanwhile", async () => {
    const server = fakeServer()
    server.drop(2, 3)
    const { q, scope } = queueWith({ target: server.target, chunkSize: 10, parallel: 2, retryDelay: 5, storage: memoryStorage() })
    q.add([fileOf(50)])
    await until(() => q.items[0]!.retrying === true)
    await until(() => finished(q.items[0]))
    expect(q.items[0]!.status).toBe("done")
    expect(q.items[0]!.retrying).toBe(false)
    expect(server.puts.filter((i) => i === 2)).toHaveLength(1)
    scope.stop()
  })

  test("a chunk that keeps failing fails the file after `retries`, stops the others, and keeps the id to resume", async () => {
    const server = fakeServer()
    server.drop(1, 99)
    const storage = memoryStorage()
    const { q, scope } = queueWith({ target: server.target, chunkSize: 10, parallel: 1, retries: 2, retryDelay: 1, storage })
    q.add([fileOf(60)])
    await until(() => finished(q.items[0]))
    const item = q.items[0]!
    expect(item.status).toBe("error")
    expect(item.error).toBe("connection reset")
    // Parallel 1: chunk 0 went, chunk 1 gave up, nothing after it was sent.
    expect(server.puts).toEqual([0])
    await until(() => q.interrupted.value.length === 1)
    expect(q.interrupted.value[0]).toMatchObject({ name: "world.zip", path: "world.zip", size: 60 })
    scope.stop()
  })

  test("a refusal is not retried and drops the kept id", async () => {
    let puts = 0
    const storage = memoryStorage()
    const target: ChunkedTarget = {
      begin: async () => ({ uploadId: "r", confirmed: [] }),
      async putChunk() {
        puts++
        throw new Refused("quota exceeded")
      },
      finish: async () => ({}),
    }
    const { q, scope } = queueWith({ target, chunkSize: 10, parallel: 1, retryDelay: 1, retryable: (e) => !(e instanceof Refused), storage })
    q.add([fileOf(30)])
    await until(() => finished(q.items[0]))
    expect(q.items[0]!.status).toBe("error")
    expect(q.items[0]!.error).toBe("quota exceeded")
    expect(puts).toBe(1)
    expect(storage.data.size).toBe(0)
    scope.stop()
  })

  test("cancel aborts the chunks in flight; retry resumes the same upload and sends only what is missing", async () => {
    const server = fakeServer()
    const storage = memoryStorage()
    const { q, scope } = queueWith({ target: server.target, chunkSize: 10, parallel: 1, storage })
    // Chunk 2 never answers: the upload sits there until canceled.
    server.hang.add(2)
    q.add([fileOf(50)])
    await until(() => server.puts.length === 2)
    await tick(5)
    expect(q.items[0]!.status).toBe("uploading")
    expect(q.items[0]!.chunksDone).toBe(2)
    q.cancel(q.items[0]!.id)
    await until(() => finished(q.items[0]))
    expect(q.items[0]!.status).toBe("canceled")
    const sentBefore = server.puts.length
    expect(sentBefore).toBe(2)
    expect(storage.data.size).toBe(1)

    server.hang.clear()
    q.retry(q.items[0]!.id)
    await until(() => finished(q.items[0]))
    const item = q.items[0]!
    expect(item.status).toBe("done")
    expect(server.log.begins.at(-1)!.resumeId).toBe("u1")
    expect(item.resumed).toBe(sentBefore)
    expect(item.result).toMatchObject({ uploadId: "u1", resumed: sentBefore, sent: 5 - sentBefore })
    // No chunk went twice.
    expect(new Set(server.puts).size).toBe(server.puts.length)
    scope.stop()
  })

  test("after a reload the same file dropped again resumes: confirmed bytes count from the start", async () => {
    const server = fakeServer()
    const storage = memoryStorage()
    server.drop(3, 99)
    const first = queueWith({ target: server.target, chunkSize: 10, parallel: 1, retries: 0, storage, scope: "srv-1" })
    first.q.add([fileOf(55)])
    await until(() => finished(first.q.items[0]))
    expect(first.q.items[0]!.status).toBe("error")
    // The page goes away mid-upload.
    first.scope.stop()
    expect(server.puts).toEqual([0, 1, 2])

    // "Reload": a new queue over the same storage, the connection back.
    server.drop(3, 0)
    const second = queueWith({ target: server.target, chunkSize: 10, parallel: 2, storage, scope: "srv-1" })
    await until(() => second.q.interrupted.value.length === 1)
    // What the row showed as the first chunk of the resumed run went out.
    const seen: { loaded: number; chunksDone?: number; resumed?: number }[] = []
    server.hooks.onPut = () => {
      const i = second.q.items[0]!
      seen.push({ loaded: i.loaded, chunksDone: i.chunksDone, resumed: i.resumed })
    }
    second.q.add([fileOf(55)])
    await until(() => finished(second.q.items[0]))
    const item = second.q.items[0]!
    expect(item.status).toBe("done")
    expect(item.resumed).toBe(3)
    expect(server.log.begins.at(-1)!.resumeId).toBe("u1")
    expect(server.puts.slice(3).sort()).toEqual([3, 4, 5])
    expect(seen[0]).toEqual({ loaded: 30, chunksDone: 3, resumed: 3 })
    await until(() => second.q.interrupted.value.length === 0)
    second.scope.stop()
  })

  test("a resume the target no longer knows starts over with a new id", async () => {
    const server = fakeServer()
    const storage = memoryStorage()
    resumeStore("default", storage).set(resumeKey("world.zip", 30, 1_700_000_000_000), {
      uploadId: "gone",
      name: "world.zip",
      path: "world.zip",
      size: 30,
      lastModified: 1_700_000_000_000,
      chunkSize: 10,
      savedAt: 1,
    })
    const { q, scope } = queueWith({ target: server.target, chunkSize: 10, storage })
    q.add([fileOf(30)])
    await until(() => finished(q.items[0]))
    expect(server.log.begins[0]!.resumeId).toBe("gone")
    expect(q.items[0]!.resumed).toBe(0)
    expect(q.items[0]!.result).toMatchObject({ uploadId: "u1", sent: 3 })
    scope.stop()
  })

  test("a different file at the same path, or another chunk size, does not resume", async () => {
    const server = fakeServer()
    const storage = memoryStorage()
    const store = resumeStore("default", storage)
    store.set(resumeKey("world.zip", 30, 1_700_000_000_000), { uploadId: "old", name: "world.zip", path: "world.zip", size: 30, lastModified: 1_700_000_000_000, chunkSize: 5, savedAt: 1 })
    const { q, scope } = queueWith({ target: server.target, chunkSize: 10, storage })
    q.add([fileOf(30)])
    await until(() => finished(q.items[0]))
    expect(server.log.begins[0]!.resumeId).toBeUndefined()
    q.add([fileOf(31)])
    await until(() => finished(q.items[1]))
    expect(server.log.begins[1]!.resumeId).toBeUndefined()
    scope.stop()
  })

  test("forget drops an interrupted upload; scope and path key it", async () => {
    const storage = memoryStorage()
    resumeStore("a", storage).set("k1", { uploadId: "1", name: "x", path: "d/x", size: 1, lastModified: 1, chunkSize: 10, savedAt: 1 })
    resumeStore("b", storage).set("k2", { uploadId: "2", name: "y", path: "y", size: 1, lastModified: 1, chunkSize: 10, savedAt: 1 })
    const { q, scope } = queueWith({ target: fakeServer().target, storage, scope: () => "a" })
    await until(() => q.interrupted.value.length === 1)
    expect(q.interrupted.value[0]!.path).toBe("d/x")
    q.forget("k1")
    await until(() => q.interrupted.value.length === 0)
    expect(resumeStore("b", storage).list()).toHaveLength(1)
    scope.stop()
  })

  test("storage that throws everywhere still uploads, just without resume", async () => {
    const broken: KitStorage = {
      get: () => {
        throw new Error("SecurityError")
      },
      set: () => {
        throw new Error("QuotaExceeded")
      },
      remove: () => {
        throw new Error("SecurityError")
      },
    }
    const server = fakeServer()
    const { q, scope } = queueWith({ target: server.target, chunkSize: 10, storage: broken })
    q.add([fileOf(25)])
    await until(() => finished(q.items[0]))
    expect(q.items[0]!.status).toBe("done")
    scope.stop()
  })

  test("a broken stored record reads as nothing stored", () => {
    const storage = memoryStorage()
    storage.set("lp-upload:default", "{not json")
    expect(resumeStore("default", storage).list()).toEqual([])
    storage.set("lp-upload:default", JSON.stringify({ a: { uploadId: 3 }, b: null }))
    expect(resumeStore("default", storage).list()).toEqual([])
  })

  test("an empty file is one empty chunk", async () => {
    const server = fakeServer()
    const { q, scope } = queueWith({ target: server.target, storage: memoryStorage() })
    q.add([fileOf(0, "empty.txt")])
    await until(() => finished(q.items[0]))
    expect(q.items[0]!.status).toBe("done")
    expect(server.puts).toEqual([0])
    expect(server.log.finishes[0]).toEqual([await sha256Hex(new Uint8Array())])
    scope.stop()
  })

  test("finish is retried after a drop too", async () => {
    let tries = 0
    const target: ChunkedTarget = {
      begin: async () => ({ uploadId: "f", confirmed: [] }),
      putChunk: async () => {},
      async finish() {
        if (++tries < 3) throw new Unreachable("gateway timeout")
        return { etag: "e" }
      },
    }
    const { q, scope } = queueWith({ target, chunkSize: 10, retryDelay: 1, storage: memoryStorage() })
    q.add([fileOf(15)])
    await until(() => finished(q.items[0]))
    expect(q.items[0]!.status).toBe("done")
    expect(tries).toBe(3)
    scope.stop()
  })

  test("runChunked: cancel before begin answers rejects without calling put", async () => {
    let puts = 0
    const ac = new AbortController()
    const target: ChunkedTarget = {
      async begin() {
        ac.abort()
        return { uploadId: "c", confirmed: [] }
      },
      putChunk: async () => void puts++,
      finish: async () => ({}),
    }
    const storage = memoryStorage()
    await expect(
      runChunked(fileOf(20), { target, chunkSize: 10, storage }, { signal: ac.signal, progress: () => {}, update: () => {} }, () => {}),
    ).rejects.toBeDefined()
    expect(puts).toBe(0)
    // Canceled, not refused: kept for a resume.
    expect(resumeStore("default", storage).list()).toHaveLength(1)
  })
})
