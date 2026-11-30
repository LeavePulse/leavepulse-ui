import { computed, getCurrentScope, onScopeDispose, reactive, type ComputedRef } from "vue"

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
 */
export type UploadStatus = "queued" | "uploading" | "done" | "error" | "canceled"

export interface UploadItem {
  id: string
  name: string
  /** Bytes. */
  size: number
  /** Bytes sent so far. */
  loaded: number
  status: UploadStatus
  /** The failure's message, when `status` is "error". */
  error?: string
  /** What the upload resolved with, once done. */
  result?: unknown
  file?: File
}

export interface UploadContext {
  signal: AbortSignal
  /** Report progress: bytes sent, and the total when it differs from the file's size. */
  progress: (loaded: number, total?: number) => void
}

export interface UploadQueueOptions {
  upload: (file: File, context: UploadContext) => Promise<unknown>
  /** Uploads at once. */
  concurrency?: number
  /** Finished entries leave the list after this many ms; 0 keeps them. */
  removeDoneAfter?: number
}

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
}

let seq = 0

export function useUploadQueue(options: UploadQueueOptions): UploadQueue {
  const items = reactive<UploadItem[]>([])
  const controllers = new Map<string, AbortController>()
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const concurrency = () => Math.max(1, options.concurrency ?? 3)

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
    try {
      item.result = await options.upload(item.file, {
        signal: controller.signal,
        progress: (loaded, total) => {
          if (total && total !== item.size) item.size = total
          item.loaded = Math.min(loaded, item.size)
        },
      })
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
      controllers.forEach((c) => c.abort())
      timers.forEach((t) => clearTimeout(t))
    })
  return { items, add, cancel, retry, remove, clearFinished, progress, busy }
}
