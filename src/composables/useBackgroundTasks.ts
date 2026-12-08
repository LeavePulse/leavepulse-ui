import { computed, reactive, readonly, type ComputedRef, type DeepReadonly } from "vue"

/*
 * Work that runs while people do something else: an import, a backup, a job a
 * server runs on their behalf. It is kept at module level, so it outlives the
 * dialog that started it: closing the import window does not lose the import,
 * and LpTaskBadge in the header still shows it going.
 *
 *   const task = backgroundTasks.begin("Import modpack", { cancel: () => ctrl.abort() })
 *   task.update({ phase: "Copying files", detail: "142 of 380" })
 *   task.done()            // or task.fail("Disk is full")
 *
 * Or `backgroundTasks.run(name, (task) => work(task))`, which finishes or
 * fails the task by how the promise settles. Work without bytes or percent
 * goes by phases; `progress` (0..1) is there for work that does know.
 *
 * A finished task stays for `keepDone` ms so it is seen, then leaves the list;
 * a failed one stays until it is retried or removed, since its reason is the
 * thing to read. A store of its own (`createTaskStore`) suits a list that
 * belongs to one place rather than the whole app.
 */

export type TaskStatus = "queued" | "running" | "done" | "failed" | "canceled"

export interface TaskItem {
  id: string
  name: string
  status: TaskStatus
  /** What it is doing now ("Copying files"), shown under the name. */
  phase?: string
  /** A detail of the phase ("142 of 380"), beside it. */
  detail?: string
  /** 0..1 when the work knows how far it is; absent goes by phases alone. */
  progress?: number | null
  /** Why it failed. */
  error?: string
  /** It has a Cancel (an `cancel` was given and it is still going). */
  cancelable: boolean
  /** It has a Retry (a `retry` was given and it failed or was canceled). */
  retryable: boolean
  startedAt: number
  endedAt?: number
}

export interface TaskOptions {
  /**
   * The app's own id, tying the task to an object of its own (a row, a file,
   * an instance). A begin with an id that is still queued or running returns
   * that task's handle instead of starting a second one; a finished one with
   * the id is replaced.
   */
  id?: string
  phase?: string
  detail?: string
  /** Starts waiting rather than running. */
  queued?: boolean
  /** Called by Cancel; the task is marked canceled. */
  cancel?: () => void
  /** Called by Retry; the task goes back to running, and the call may report through the same handle. */
  retry?: (task: TaskHandle) => void | Promise<void>
}

export interface TaskPatch {
  name?: string
  phase?: string
  detail?: string
  progress?: number | null
}

export interface TaskHandle {
  readonly id: string
  start(): void
  update(patch: TaskPatch): void
  done(detail?: string): void
  fail(reason?: string): void
  canceled(): void
}

export interface TaskStore {
  items: DeepReadonly<TaskItem[]>
  /** One task by id, reactive (read it in a computed or template). */
  get(id: string): DeepReadonly<TaskItem> | undefined
  /** How many are queued or running. */
  active: ComputedRef<number>
  begin(name: string, options?: TaskOptions): TaskHandle
  run<T>(name: string, work: (task: TaskHandle) => Promise<T>, options?: Omit<TaskOptions, "retry">): Promise<T>
  cancel(id: string): void
  retry(id: string): void
  remove(id: string): void
  clearFinished(): void
}

export interface TaskStoreOptions {
  /** How long a finished task stays in the list, ms. 0 keeps it until removed. */
  keepDone?: number
}

const going = (status: TaskStatus) => status === "queued" || status === "running"

export function createTaskStore(options: TaskStoreOptions = {}): TaskStore {
  const keepDone = options.keepDone ?? 8000
  const items = reactive<TaskItem[]>([])
  const hooks = new Map<string, { cancel?: () => void; retry?: (task: TaskHandle) => void | Promise<void> }>()
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  let seq = 0

  const find = (id: string) => items.find((item) => item.id === id)
  const forget = (id: string) => {
    const timer = timers.get(id)
    if (timer) clearTimeout(timer)
    timers.delete(id)
  }
  function remove(id: string) {
    forget(id)
    hooks.delete(id)
    const at = items.findIndex((item) => item.id === id)
    if (at >= 0) items.splice(at, 1)
  }
  function settle(id: string, status: TaskStatus, patch: Partial<TaskItem> = {}) {
    const item = find(id)
    if (!item || !going(item.status)) return
    const hook = hooks.get(id)
    Object.assign(item, patch, { status, endedAt: Date.now(), cancelable: false, retryable: status !== "done" && !!hook?.retry })
    if (status === "done") item.progress = item.progress == null ? item.progress : 1
    if (status === "done" && keepDone > 0) timers.set(id, setTimeout(() => remove(id), keepDone))
  }

  function handle(id: string): TaskHandle {
    return {
      id,
      start() {
        const item = find(id)
        if (item?.status === "queued") item.status = "running"
      },
      update(patch) {
        const item = find(id)
        if (!item || !going(item.status)) return
        Object.assign(item, patch)
        if (item.status === "queued") item.status = "running"
      },
      done(detail) {
        settle(id, "done", detail === undefined ? {} : { detail })
      },
      fail(reason) {
        settle(id, "failed", { error: reason })
      },
      canceled() {
        settle(id, "canceled")
      },
    }
  }

  function begin(name: string, opts: TaskOptions = {}): TaskHandle {
    if (opts.id !== undefined) {
      const existing = find(opts.id)
      if (existing && going(existing.status)) return handle(existing.id)
      if (existing) remove(existing.id)
    }
    const id = opts.id ?? `task-${++seq}`
    hooks.set(id, { cancel: opts.cancel, retry: opts.retry })
    items.unshift({
      id,
      name,
      status: opts.queued ? "queued" : "running",
      phase: opts.phase,
      detail: opts.detail,
      progress: null,
      cancelable: !!opts.cancel,
      retryable: false,
      startedAt: Date.now(),
    })
    return handle(id)
  }

  async function run<T>(name: string, work: (task: TaskHandle) => Promise<T>, opts: Omit<TaskOptions, "retry"> = {}): Promise<T> {
    const task = begin(name, opts)
    try {
      const result = await work(task)
      task.done()
      return result
    } catch (error) {
      task.fail(error instanceof Error ? error.message : String(error))
      throw error
    }
  }

  function cancel(id: string) {
    const item = find(id)
    if (!item || !going(item.status)) return
    hooks.get(id)?.cancel?.()
    settle(id, "canceled")
  }

  function retry(id: string) {
    const item = find(id)
    const again = hooks.get(id)?.retry
    if (!item || going(item.status) || !again) return
    forget(id)
    Object.assign(item, { status: "running", error: undefined, endedAt: undefined, progress: null, cancelable: !!hooks.get(id)?.cancel, retryable: false, startedAt: Date.now() })
    const task = handle(id)
    Promise.resolve()
      .then(() => again(task))
      .catch((error: unknown) => task.fail(error instanceof Error ? error.message : String(error)))
  }

  function clearFinished() {
    for (const item of [...items]) if (!going(item.status)) remove(item.id)
  }

  return {
    items: readonly(items) as DeepReadonly<TaskItem[]>,
    get: (id) => find(id) as DeepReadonly<TaskItem> | undefined,
    active: computed(() => items.filter((item) => going(item.status)).length),
    begin,
    run,
    cancel,
    retry,
    remove,
    clearFinished,
  }
}

/** The app's shared store: what LpTaskBadge shows unless given another. */
export const backgroundTasks = createTaskStore()
