import { reactive } from "vue"
import { LpDropzone, LpUploadList, useUploadQueue } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Upload list",
  description:
    "Files on their way up, each a chip that fills as it sends: worlds, modpacks, plugins, backups. `useUploadQueue({ upload, concurrency })` runs them (a few at a time, progress, cancel through an AbortSignal, retry) and LpUploadList draws them; LpDropzone takes the files.\n\n```ts\nconst queue = useUploadQueue({ upload: (file, { signal, progress }) => api.upload(file, { signal, onProgress: (e) => progress(e.loaded, e.total) }) })\n```\n\n- Each file flies in as a chip on a spring (bounce 40) and fills with the brand tint from its start edge as it sends; the fill fades once it is through.\n- The zone here takes up to 2 MB: a bigger file is refused visibly, shaking and dropping out of the zone with its reason.\n- A row per file: \"12 MB of 80 MB\" while it goes, then done, failed with the reason, or canceled. Cancel while it waits or goes, Retry after a failure, Remove once finished.\n- The queue also gives `progress` (0–1 over everything in flight), `busy` and `clearFinished()`.\n- Here uploads are simulated; a file whose name starts with \"bad\" fails halfway.",
  components: { LpDropzone, LpUploadList },
  state: () => {
    const queue = useUploadQueue({
      concurrency: 2,
      upload: (file, { signal, progress }) =>
        new Promise((resolve, reject) => {
          let sent = 0
          const step = Math.max(file.size / 25, 20_000)
          const timer = setInterval(() => {
            sent = Math.min(file.size, sent + step)
            progress(sent)
            if (file.name.startsWith("bad") && sent > file.size / 2) {
              clearInterval(timer)
              reject(new Error("The server ran out of disk"))
            } else if (sent >= file.size) {
              clearInterval(timer)
              resolve(null)
            }
          }, 120)
          signal.addEventListener("abort", () => (clearInterval(timer), reject(new Error("aborted"))))
        }),
    })
    const s = reactive({
      queue,
      demo: () =>
        queue.add([
          new File([new Uint8Array(3_400_000)], "survival-world.zip"),
          new File([new Uint8Array(820_000)], "bad-plugin.jar"),
          new File([new Uint8Array(1_200_000)], "modpack.mrpack"),
        ]),
    })
    return s
  },
  template: `<div class="flex w-[28rem] max-w-full flex-col gap-3">
  <LpDropzone multiple :max-bytes="2 * 1024 * 1024" @files="queue.add" />
  <button type="button" class="self-start text-sm text-brand underline-offset-2 hover:underline" @click="demo">Add three example files</button>
  <LpUploadList :items="queue.items" @cancel="queue.cancel" @retry="queue.retry" @remove="queue.remove" />
</div>`,
  thumbState: false,
  thumb: `<div class="flex w-56 flex-col gap-2 text-xs">
  <div v-for="(f, i) in [['survival-world.zip', 64, ''], ['bad-plugin.jar', 0, 'Failed'], ['modpack.mrpack', 100, '']]" :key="i" class="relative isolate overflow-hidden rounded-control bg-surface-soft px-2 py-1.5">
    <div v-if="!f[2] && f[1] < 100" class="absolute inset-y-0 start-0 -z-10 bg-brand-soft" :style="{ width: f[1] + '%' }" />
    <div class="flex justify-between"><span>{{ f[0] }}</span><span :class="f[2] ? 'text-danger' : 'text-muted'">{{ f[2] || (f[1] === 100 ? '1.2 MB' : f[1] + '%') }}</span></div>
  </div>
</div>`,
} satisfies EntryDef
