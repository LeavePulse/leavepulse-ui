import { reactive } from "vue"
import { LpTaskBadge, LpTaskList, createTaskStore, type TaskHandle } from "../../../../src"
import type { EntryDef } from "../shared"

const PHASES = ["Reading the folder", "Checking files", "Copying files", "Writing the index"]

function simulate(task: TaskHandle, total: number, fails: boolean): () => void {
  let done = 0
  const timer = setInterval(() => {
    done += 1
    const phase = PHASES[Math.min(PHASES.length - 1, Math.floor((done / total) * PHASES.length))]
    task.update({ phase, detail: `${done} of ${total}` })
    if (fails && done > total / 2) {
      clearInterval(timer)
      task.fail("A file is locked by another program")
    } else if (done >= total) {
      clearInterval(timer)
      task.done()
    }
  }, 180)
  return () => clearInterval(timer)
}

export default {
  name: "Task list",
  description:
    "Background work that is not a byte count: a folder import, a backup, a job a server runs. `createTaskStore()` (or the shared `backgroundTasks`) keeps the tasks at module level, so closing the dialog that started one does not lose it; LpTaskList draws a list, LpTaskBadge puts it in the header behind a spinner and a count.\n\n```ts\nconst task = backgroundTasks.begin(\"Import modpack\", { cancel: () => ctrl.abort(), retry: (again) => start(again) })\ntask.update({ phase: \"Copying files\", detail: \"142 of 380\" })\ntask.done() // or task.fail(\"Disk is full\")\n```\n\n- A row per task: its name, the phase and a detail under it, then done, failed with the reason, or canceled.\n- Without `progress` a running row shimmers (going, how far unknown); with `progress` (0..1) it fills like an upload.\n- Cancel while it waits or runs, when the task gave a `cancel`; Retry after a failure or cancel, when it gave a `retry`; Remove once finished. A finished task leaves the list by itself after `keepDone` (8 s); a failed one stays until removed.\n- `run(name, work)` finishes or fails the task by how the promise settles.\n- `{ id }` ties a task to the app's own object: beginning it again while it runs returns the same task, and `get(id)` reads its row.\n- Here the work is simulated; the second import fails halfway.",
  components: { LpTaskList, LpTaskBadge },
  state: () => {
    const store = createTaskStore()
    const start = (name: string, total: number, fails: boolean) => {
      let stop = () => {}
      const task = store.begin(name, {
        phase: PHASES[0],
        cancel: () => stop(),
        retry: (again) => {
          stop = simulate(again, total, false)
        },
      })
      stop = simulate(task, total, fails)
    }
    return reactive({
      store,
      demo: () => {
        start("Import modpack", 24, false)
        start("Import world", 30, true)
        start("Back up the server", 40, false)
      },
    })
  },
  template: `<div class="flex w-[28rem] max-w-full flex-col gap-3">
  <div class="flex items-center gap-2">
    <button type="button" class="text-sm text-brand underline-offset-2 hover:underline" @click="demo">Start three tasks</button>
    <span class="flex-1" />
    <LpTaskBadge :store="store" />
  </div>
  <LpTaskList :items="store.items" @cancel="store.cancel" @retry="store.retry" @remove="store.remove" />
</div>`,
  thumbState: false,
  thumb: `<div class="flex w-56 flex-col gap-2 text-xs">
  <div v-for="(t, i) in [['Import modpack', 'Copying files · 12 of 24', ''], ['Import world', '', 'Failed'], ['Back up the server', '', 'Done']]" :key="i" class="rounded-control bg-surface-soft px-2 py-1.5">
    <div class="flex justify-between"><span>{{ t[0] }}</span><span :class="t[2] === 'Failed' ? 'text-danger' : 'text-muted'">{{ t[2] }}</span></div>
    <div v-if="t[1]" class="text-muted">{{ t[1] }}</div>
  </div>
</div>`,
} satisfies EntryDef
