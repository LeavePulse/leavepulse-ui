import { effectScope, reactive, shallowRef, type EffectScope } from "vue"
import { LpButton, LpDropzone, LpSwitch, LpUploadList, browserSessionStorage, useUploadQueue, type ChunkedTarget, type UploadQueue } from "../../../../src"
import type { EntryDef } from "../shared"

/*
 * A fake server for the example: what it has stored lives in sessionStorage
 * (chunk indexes per upload, not the bytes), so it outlives a real reload of
 * the page just as the queue's upload ids do. A switch breaks its connection.
 */
const SERVER_KEY = "lp-preview:fake-upload-server"
type Stored = Record<string, number[]>
const readServer = (): Stored => {
  try {
    return JSON.parse(browserSessionStorage.get(SERVER_KEY) ?? "{}") as Stored
  } catch {
    return {}
  }
}
const writeServer = (s: Stored) => browserSessionStorage.set(SERVER_KEY, JSON.stringify(s))

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal.addEventListener("abort", () => (clearTimeout(t), reject(signal.reason)), { once: true })
  })
}

function fakeTarget(net: { broken: boolean }): ChunkedTarget {
  return {
    async begin(_file, meta) {
      await sleep(200, meta.signal)
      if (net.broken) throw new TypeError("Failed to fetch")
      const server = readServer()
      if (meta.resumeId && server[meta.resumeId]) return { uploadId: meta.resumeId, confirmed: server[meta.resumeId]! }
      const id = Math.random().toString(36).slice(2, 10)
      writeServer({ ...server, [id]: [] })
      return { uploadId: id, confirmed: [] }
    },
    async putChunk(id, index, _bytes, _sha, signal) {
      await sleep(260 + Math.random() * 240, signal)
      if (net.broken) throw new TypeError("Failed to fetch")
      const server = readServer()
      server[id] = [...new Set([...(server[id] ?? []), index])]
      writeServer(server)
    },
    async finish(id, _hashes, signal) {
      await sleep(300, signal)
      if (net.broken) throw new TypeError("Failed to fetch")
      const server = readServer()
      delete server[id]
      writeServer(server)
      return { etag: id }
    },
  }
}

export default {
  name: "Chunked upload",
  description:
    "Big files in chunks that survive a broken connection and a reload. The app keeps its protocol in a `ChunkedTarget` (`begin`, `putChunk`, `finish`); `useUploadQueue({ chunked: { target } })` slices the file (8 MiB by default), hashes each chunk with SHA-256, sends 4 at once, retries a dropped one with backoff, and keeps the upload id in sessionStorage under the scope, path, size and modification time.\n\n```ts\nconst queue = useUploadQueue({ chunked: { target, scope: serverId, path: (f) => dir + f.name, retryable: (e) => !(e instanceof Refused) } })\n```\n\n- LpUploadList counts chunks (\"9 of 24 chunks\"), says \"Reconnecting…\" while a chunk waits for its retry, and tags a continued upload \"Resumed\".\n- `queue.interrupted` lists this tab's unfinished uploads; dropping the same file again continues it, `queue.forget(key)` lets it go.\n- The chunked half loads on first use, so a queue without `chunked` does not pay for it.\n- Here the server is fake (it keeps chunk numbers in sessionStorage). Break the connection mid-upload, then mend it; or press \"Reload\" (or reload the page for real) and drop the same file again.",
  components: { LpButton, LpDropzone, LpSwitch, LpUploadList },
  thumbState: false,
  state: () => {
    const net = reactive({ broken: false })
    const target = fakeTarget(net)
    let scope: EffectScope | null = null
    const queue = shallowRef<UploadQueue | null>(null)
    const make = () => {
      scope?.stop()
      scope = effectScope(true)
      queue.value = scope.run(() => useUploadQueue({ concurrency: 1, chunked: { target, scope: "preview", chunkSize: 1 << 20, retryDelay: 600 } }))!
    }
    make()
    const s = reactive({
      net,
      queue,
      sample: null as File | null,
      start() {
        // One file kept for the whole visit, so "drop it again" is the same file (same size and time).
        s.sample ??= new File([new Uint8Array(24 << 20)], "survival-world.zip", { lastModified: 1_767_225_600_000 })
        queue.value!.add([s.sample])
      },
      /** What a reload does to the queue: every upload in flight stops, the list empties; the ids stay in sessionStorage. */
      reload: make,
      add: (files: File[]) => queue.value!.add(files),
    })
    return s
  },
  template: `<div class="flex w-[30rem] max-w-full flex-col gap-3">
  <LpDropzone multiple @files="add" />
  <div class="flex flex-wrap items-center gap-2">
    <LpButton size="sm" @click="start">Upload a 24 MB example</LpButton>
    <LpButton size="sm" variant="ghost" @click="reload">Reload</LpButton>
    <LpSwitch v-model="net.broken" label="Connection broken" class="ms-auto" />
  </div>
  <LpUploadList :items="queue.items" @cancel="queue.cancel" @retry="queue.retry" @remove="queue.remove" />
  <div v-if="queue.interrupted.length" class="flex flex-col gap-1 text-xs text-muted">
    <span>Interrupted in this tab: drop the same file again to continue.</span>
    <div v-for="u in queue.interrupted" :key="u.key" class="flex items-center gap-2">
      <span class="truncate text-ink">{{ u.name }}</span>
      <LpButton size="xs" variant="ghost" @click="queue.forget(u.key)">Forget</LpButton>
    </div>
  </div>
</div>`,
  thumb: `<div class="flex w-56 flex-col gap-2 text-xs">
  <div class="relative isolate overflow-hidden rounded-control bg-surface-soft px-2 py-1.5">
    <div class="absolute inset-y-0 start-0 -z-10 bg-brand-soft" style="width: 38%" />
    <div class="flex justify-between gap-2"><span class="truncate">survival-world.zip</span><span class="flex gap-1 text-muted"><span class="rounded-pill bg-brand-soft px-1 text-brand">Resumed</span>9 of 24 chunks</span></div>
  </div>
  <div class="relative isolate overflow-hidden rounded-control bg-surface-soft px-2 py-1.5">
    <div class="absolute inset-y-0 start-0 -z-10 bg-brand-soft" style="width: 62%" />
    <div class="flex justify-between"><span>backup.tar</span><span class="text-muted">Reconnecting…</span></div>
  </div>
</div>`,
} satisfies EntryDef
