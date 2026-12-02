import { computed, getCurrentScope, onScopeDispose, reactive, shallowRef, type ComputedRef, type ShallowRef } from "vue"
import type { KitStorage } from "./useLpConfig"

/*
 * Files on their way up, one entry each with its progress, and the queue that
 * runs them a few at a time: worlds, mods, plugins, backups. The app gives the
 * upload itself; the queue does the rest (order, concurrency, progress,
 * cancel, retry), and LpUploadList draws it.
 *
 *   const queue = useUploadQueue({
 *     upload: (file, { signal, progress }) => api.upload(file, { signal, onUploadProgress: (e) => progress(e.loaded, e.total) }),
 *   })
 *   <LpDropzone @files="queue.add" />
 *   <LpUploadList :items="queue.items" @cancel="queue.cancel" @retry="queue.retry" @remove="queue.remove" />
 *
 * Big files go in chunks instead: give `chunked` with the app's protocol (a
 * ChunkedTarget) and the queue slices, hashes, sends a few chunks at once,
 * retries a dropped one with backoff, and resumes after a reload when the
 * same file is dropped again. That half loads on first use.
 *
 *   const queue = useUploadQueue({ chunked: { target, scope: serverId, path: (f) => dir + f.name } })
 */
export type UploadStatus = "queued" | "uploading" | "done" | "error" | "canceled"

export interface UploadItem {
  id: string
  name: string
  /** Bytes. */
  size: number
  /** Bytes sent so far (chunked: bytes the target has confirmed). */
  loaded: number
  status: UploadStatus
  /** The failure's message, when `status` is "error". */
  error?: string
  /** What the upload resolved with, once done. */
  result?: unknown
  file?: File
  /** Chunked uploads: how many chunks the file has. */
  chunks?: number
  /** Chunked uploads: chunks the target has confirmed, those from before a resume included. */
  chunksDone?: number
  /** Chunked uploads: chunks already there when this run began; above 0 the upload is a resume. */
  resumed?: number
  /** Chunked uploads: a chunk failed and waits to be sent again (the connection dropped). */
  retrying?: boolean
}

export interface UploadContext {
  signal: AbortSignal
  /** Report progress: bytes sent, and the total when it differs from the file's size. */
  progress: (loaded: number, total?: number) => void
}

/** What `begin` is told about the file. */
export interface ChunkedBeginMeta {
  /** Where the file goes (`chunked.path`, else its name). */
  path: string
  size: number
  lastModified: number
  chunkSize: number
  /** How many chunks it has (an empty file has one, empty). */
  chunks: number
  /** This file's unfinished upload kept from before (a reload, a drop): continue it if the target still has it. */
  resumeId?: string
  signal: AbortSignal
}

/** The app's side of a chunked upload. The protocol stays in the app; the queue only calls these. */
export interface ChunkedTarget {
  /** Start an upload, or pick up `meta.resumeId`; answer its id and the indexes of the chunks already stored. */
  begin(file: File, meta: ChunkedBeginMeta): Promise<{ uploadId: string; confirmed: number[] }>
  /** Store chunk `index`. `sha256Hex` is the lowercase hex SHA-256 of `bytes`. */
  putChunk(uploadId: string, index: number, bytes: Uint8Array, sha256Hex: string, signal: AbortSignal): Promise<void>
  /** Every chunk is stored: assemble them. `chunkHashes` are the hex hashes in index order. */
  finish(uploadId: string, chunkHashes: string[], signal: AbortSignal): Promise<{ etag?: string } | void>
}

export interface ChunkedUploadOptions {
  target: ChunkedTarget
  /** What the uploads belong to (a server, a bucket): part of the key the upload id is kept under. Default "default". */
  scope?: string | (() => string)
  /** A file's target path, part of that key too. Default: its name. */
  path?: (file: File) => string
  /** Bytes per chunk. Default 8 MiB. */
  chunkSize?: number
  /** Chunks sent at once, per file. Default 4. */
  parallel?: number
  /** Tries again after a failure before the file fails. Default 6. */
  retries?: number
  /** First backoff in ms, doubled each time (with jitter, at most 15 s). Default 400. */
  retryDelay?: number
  /** Whether a failure is worth another try (a dropped connection) or final (a refusal). Default: every failure. */
  retryable?: (error: unknown) => boolean
  /** Where upload ids are kept. Default: the browser's sessionStorage, so a reload of the tab resumes. */
  storage?: KitStorage
}

/** What a chunked upload resolves with, as its item's `result`. */
export interface ChunkedUploadResult {
  uploadId: string
  etag?: string
  /** Chunks sent in this run. */
  sent: number
  /** Chunks the target already had. */
  resumed: number
}

/** An upload left unfinished in this tab: drop the same file again to continue it, or `forget` it. */
export interface InterruptedUpload {
  key: string
  name: string
  path: string
  size: number
  lastModified: number
  savedAt: number
}

interface QueueCommon {
  /** Uploads at once. */
  concurrency?: number
  /** Finished entries leave the list after this many ms; 0 keeps them. */
  removeDoneAfter?: number
}

export type UploadQueueOptions = QueueCommon &
  (
    | { upload: (file: File, context: UploadContext) => Promise<unknown>; chunked?: never }
    | { chunked: ChunkedUploadOptions; upload?: never }
  )

export interface UploadQueue {
  items: UploadItem[]
  add: (files: File[] | FileList) => void
  cancel: (id: string) => void
  retry: (id: string) => void
  remove: (id: string) => void
  /** Remove every finished, failed and canceled entry. */
  clearFinished: () => void
  /** Bytes sent of all bytes queued or sending, 0–1. */
  progress: ComputedRef<number>
  busy: ComputedRef<boolean>
  /** Chunked queues: this scope's uploads left unfinished in the tab (a reload, a drop). Empty otherwise. */
  interrupted: ShallowRef<InterruptedUpload[]>
  /** Drop an interrupted upload's kept id: that file starts over next time. */
  forget: (key: string) => void
}

let seq = 0

let chunkedModule: Promise<typeof import("./chunkedUpload")> | null = null
const loadChunked = () => (chunkedModule ??= import("./chunkedUpload"))

export function useUploadQueue(options: UploadQueueOptions): UploadQueue {
  const items = reactive<UploadItem[]>([])
  const controllers = new Map<string, AbortController>()
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const concurrency = () => Math.max(1, options.concurrency ?? 3)

  const chunked = options.chunked
  const interrupted = shallowRef<InterruptedUpload[]>([])
  let disposed = false
  const scopeName = () => (chunked && (typeof chunked.scope === "function" ? chunked.scope() : chunked.scope)) || "default"
  async function refresh() {
    if (!chunked) return
    const m = await loadChunked()
    if (!disposed) interrupted.value = m.resumeStore(scopeName(), chunked.storage).list()
  }
  function forget(key: string) {
    if (!chunked) return
    void loadChunked().then((m) => {
      m.resumeStore(scopeName(), chunked.storage).delete(key)
      return refresh()
    })
  }
  if (chunked) void refresh()

  function run(item: UploadItem, file: File, signal: AbortSignal): Promise<unknown> {
    const progress = (loaded: number, total?: number) => {
      if (total && total !== item.size) item.size = total
      item.loaded = Math.min(loaded, item.size)
    }
    if (!chunked) return options.upload!(file, { signal, progress })
    return loadChunked().then((m) => m.runChunked(file, chunked, { signal, progress, update: (patch) => Object.assign(item, patch) }, refresh))
  }

  function pump() {
    while (items.filter((i) => i.status === "uploading").length < concurrency()) {
      const next = items.find((i) => i.status === "queued")
      if (!next) return
      void start(next)
    }
  }

  async function start(item: UploadItem) {
    // An entry with no file (restored from storage, pushed by hand) cannot run:
    // left queued, the pump would pick it again and spin.
    if (!item.file) {
      item.status = "error"
      item.error = item.error ?? "No file"
      return
    }
    const controller = new AbortController()
    controllers.set(item.id, controller)
    item.status = "uploading"
    item.loaded = 0
    item.error = undefined
    item.retrying = undefined
    try {
      item.result = await run(item, item.file, controller.signal)
      // Canceled, but the app's upload finished anyway (it ignored the signal):
      // still canceled, and its slot is free.
      if (controller.signal.aborted) {
        item.status = "canceled"
        return
      }
      item.loaded = item.size
      item.status = "done"
      if (options.removeDoneAfter) {
        const t = setTimeout(() => {
          timers.delete(t)
          remove(item.id)
        }, options.removeDoneAfter)
        timers.add(t)
      }
    } catch (e) {
      if (controller.signal.aborted) item.status = "canceled"
      else {
        item.status = "error"
        item.error = e instanceof Error ? e.message : String(e)
      }
    } finally {
      controllers.delete(item.id)
      pump()
    }
  }

  function add(files: File[] | FileList) {
    for (const file of Array.from(files)) {
      items.push({ id: `up-${++seq}`, name: file.name, size: file.size, loaded: 0, status: "queued", file })
    }
    pump()
  }
  const find = (id: string) => items.find((i) => i.id === id)
  function cancel(id: string) {
    const item = find(id)
    if (!item) return
    if (item.status === "queued") item.status = "canceled"
    controllers.get(id)?.abort()
  }
  function retry(id: string) {
    const item = find(id)
    if (!item || (item.status !== "error" && item.status !== "canceled")) return
    item.status = "queued"
    item.loaded = 0
    pump()
  }
  function remove(id: string) {
    controllers.get(id)?.abort()
    const at = items.findIndex((i) => i.id === id)
    if (at >= 0) items.splice(at, 1)
  }
  function clearFinished() {
    for (const item of [...items]) if (item.status !== "queued" && item.status !== "uploading") remove(item.id)
  }

  const active = computed(() => items.filter((i) => i.status === "queued" || i.status === "uploading"))
  const progress = computed(() => {
    const total = active.value.reduce((n, i) => n + i.size, 0)
    return total ? active.value.reduce((n, i) => n + i.loaded, 0) / total : 0
  })
  const busy = computed(() => active.value.length > 0)

  if (getCurrentScope())
    onScopeDispose(() => {
      disposed = true
      controllers.forEach((c) => c.abort())
      timers.forEach((t) => clearTimeout(t))
    })
  return { items, add, cancel, retry, remove, clearFinished, progress, busy, interrupted, forget }
}
