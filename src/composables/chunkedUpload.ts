import type { KitStorage } from "./useLpConfig"
import { browserSessionStorage } from "./usePersisted"
import type { ChunkedUploadOptions, ChunkedUploadResult, InterruptedUpload } from "./useUploadQueue"

/*
 * The chunked, resumable half of useUploadQueue, loaded only by a queue given
 * `chunked`. The app keeps the protocol (a ChunkedTarget: begin, putChunk,
 * finish); this runs it: slices the file, hashes each slice with WebCrypto,
 * sends a few at once, retries a dropped one with backoff, and keeps the
 * upload id in sessionStorage so the same file dropped again after a reload
 * continues where it stopped instead of starting over.
 */

export const DEFAULT_CHUNK = 8 << 20
export const DEFAULT_PARALLEL = 4
const DEFAULT_RETRIES = 6
const DEFAULT_DELAY = 400
const MAX_DELAY = 15_000

export interface ChunkSpan {
  index: number
  start: number
  end: number
}

/** The chunks of `size` bytes, `chunkSize` each and the last shorter. An empty file is one empty chunk. */
export function planChunks(size: number, chunkSize = DEFAULT_CHUNK): ChunkSpan[] {
  const step = Math.max(1, Math.floor(chunkSize))
  if (size <= 0) return [{ index: 0, start: 0, end: 0 }]
  const out: ChunkSpan[] = []
  for (let start = 0, index = 0; start < size; start += step, index++) out.push({ index, start, end: Math.min(size, start + step) })
  return out
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes as BufferSource)
  let out = ""
  for (const b of new Uint8Array(digest)) out += b.toString(16).padStart(2, "0")
  return out
}

/* ---- Where upload ids survive a reload ---- */

interface Saved {
  uploadId: string
  name: string
  path: string
  size: number
  lastModified: number
  chunkSize: number
  savedAt: number
}

const storeKey = (scope: string) => `lp-upload:${scope}`
/** One entry per (path, size, lastModified) inside the scope's record. */
export const resumeKey = (path: string, size: number, lastModified: number) => `${path}\n${size}\n${lastModified}`

const isSaved = (v: unknown): v is Saved => {
  const s = v as Partial<Saved> | null
  return !!s && typeof s.uploadId === "string" && typeof s.path === "string" && typeof s.size === "number" && typeof s.lastModified === "number"
}

/*
 * The scope's interrupted uploads, as one JSON record so they can be listed
 * (KitStorage cannot enumerate keys). Any read or write may fail (private
 * mode, quota): resume is a convenience, without it an upload starts over.
 */
export function resumeStore(scope: string, storage: KitStorage = browserSessionStorage) {
  const read = (): Record<string, Saved> => {
    try {
      const raw = JSON.parse(storage.get(storeKey(scope)) ?? "null") as Record<string, unknown> | null
      const out: Record<string, Saved> = {}
      if (raw && typeof raw === "object") for (const [k, v] of Object.entries(raw)) if (isSaved(v)) out[k] = v
      return out
    } catch {
      return {}
    }
  }
  const write = (all: Record<string, Saved>) => {
    try {
      if (Object.keys(all).length) storage.set(storeKey(scope), JSON.stringify(all))
      else storage.remove(storeKey(scope))
    } catch {
      // See above.
    }
  }
  return {
    get: (key: string): Saved | null => read()[key] ?? null,
    set(key: string, value: Saved) {
      const all = read()
      all[key] = value
      write(all)
    },
    delete(key: string) {
      const all = read()
      if (!(key in all)) return
      delete all[key]
      write(all)
    },
    list: (): InterruptedUpload[] =>
      Object.entries(read())
        .map(([key, s]) => ({ key, name: s.name, path: s.path, size: s.size, lastModified: s.lastModified, savedAt: s.savedAt }))
        .sort((a, b) => a.savedAt - b.savedAt),
  }
}

/* ---- The run ---- */

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason)
    const onAbort = () => {
      clearTimeout(t)
      reject(signal.reason)
    }
    const t = setTimeout(() => {
      signal.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    signal.addEventListener("abort", onAbort, { once: true })
  })
}

/** Exponential, with jitter so parallel chunks that failed together do not retry together. */
export const backoff = (attempt: number, base: number) => Math.min(MAX_DELAY, base * 2 ** attempt) * (0.5 + Math.random() / 2)

/** By default everything but a cancel is worth another try; the app narrows it (a refusal is final). */
const anyError = () => true

export interface ChunkedRunContext {
  signal: AbortSignal
  progress: (loaded: number, total?: number) => void
  /** Chunk counts and states for the list. */
  update: (patch: { chunks?: number; chunksDone?: number; resumed?: number; retrying?: boolean }) => void
}

export async function runChunked(file: File, options: ChunkedUploadOptions, ctx: ChunkedRunContext, onSaved: () => void): Promise<ChunkedUploadResult> {
  const { target } = options
  const chunkSize = options.chunkSize ?? DEFAULT_CHUNK
  const retries = options.retries ?? DEFAULT_RETRIES
  const base = options.retryDelay ?? DEFAULT_DELAY
  const retryable = options.retryable ?? anyError
  const scope = (typeof options.scope === "function" ? options.scope() : options.scope) ?? "default"
  const path = options.path?.(file) ?? file.name
  const store = resumeStore(scope, options.storage)
  const key = resumeKey(path, file.size, file.lastModified)
  const chunks = planChunks(file.size, chunkSize)
  const outer = ctx.signal

  // A chunk in its backoff shows the row as reconnecting; any success clears it.
  let waiting = 0
  async function withRetry<T>(fn: () => Promise<T>, signal: AbortSignal): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted()
      try {
        const out = await fn()
        return out
      } catch (e) {
        if (signal.aborted || !retryable(e) || attempt >= retries) throw e
        waiting++
        ctx.update({ retrying: true })
        try {
          await wait(backoff(attempt, base), signal)
        } finally {
          waiting--
        }
      }
    }
  }
  const settled = () => {
    if (!waiting) ctx.update({ retrying: false })
  }

  const saved = store.get(key)
  const resumeId = saved && saved.chunkSize === chunkSize ? saved.uploadId : undefined
  ctx.update({ chunks: chunks.length, chunksDone: 0, resumed: 0, retrying: false })

  let uploadId = ""
  try {
    const begun = await withRetry(
      () => target.begin(file, { path, size: file.size, lastModified: file.lastModified, chunkSize, chunks: chunks.length, resumeId, signal: outer }),
      outer,
    )
    settled()
    uploadId = begun.uploadId
    store.set(key, { uploadId, name: file.name, path, size: file.size, lastModified: file.lastModified, chunkSize, savedAt: saved?.savedAt ?? Date.now() })
    onSaved()

    // What the target already holds is not sent again; out-of-range indexes are ignored.
    const confirmed = new Set(begun.confirmed.filter((i) => Number.isInteger(i) && i >= 0 && i < chunks.length))
    let loaded = 0
    for (const c of chunks) if (confirmed.has(c.index)) loaded += c.end - c.start
    let done = confirmed.size
    ctx.update({ chunksDone: done, resumed: done })
    ctx.progress(loaded, file.size)

    // One chunk that gives up stops the others: an inner signal over the caller's.
    const inner = new AbortController()
    const stop = () => inner.abort(outer.reason)
    if (outer.aborted) stop()
    else outer.addEventListener("abort", stop, { once: true })
    const signal = inner.signal

    const hashes: string[] = new Array(chunks.length)
    // The ones to send first; confirmed ones are only hashed (finish needs every hash), last.
    const todo = [...chunks.filter((c) => !confirmed.has(c.index)), ...chunks.filter((c) => confirmed.has(c.index))]
    const one = async (c: ChunkSpan) => {
      const bytes = new Uint8Array(await file.slice(c.start, c.end).arrayBuffer())
      signal.throwIfAborted()
      const hash = await sha256Hex(bytes)
      hashes[c.index] = hash
      if (confirmed.has(c.index)) return
      await withRetry(() => target.putChunk(uploadId, c.index, bytes, hash, signal), signal)
      settled()
      loaded += c.end - c.start
      ctx.update({ chunksDone: ++done })
      ctx.progress(loaded, file.size)
    }
    let first: unknown
    let failed = false
    const workers = Array.from({ length: Math.max(1, Math.min(options.parallel ?? DEFAULT_PARALLEL, todo.length)) }, async () => {
      try {
        for (let c = todo.shift(); c; c = todo.shift()) await one(c)
      } catch (e) {
        // The first failure is the one reported, not the aborts it caused in the others.
        if (!failed) {
          failed = true
          first = e
        }
        inner.abort(e)
      }
    })
    await Promise.all(workers)
    outer.removeEventListener("abort", stop)
    if (outer.aborted) throw outer.reason
    if (failed) throw first

    const fin = await withRetry(() => target.finish(uploadId, hashes, outer), outer)
    settled()
    store.delete(key)
    onSaved()
    ctx.progress(file.size, file.size)
    return { uploadId, etag: fin?.etag, sent: chunks.length - confirmed.size, resumed: confirmed.size }
  } catch (e) {
    ctx.update({ retrying: false })
    // Kept for a resume only when one can help: a cancel or a drop, not a refusal.
    if (!outer.aborted && !retryable(e)) {
      store.delete(key)
      onSaved()
    }
    throw e
  }
}
