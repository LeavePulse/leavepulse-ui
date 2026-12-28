<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpTaskList. `{name}` is the task's name. */
export type TaskListLabels = {
  list: string
  queued: string
  running: string
  done: string
  failed: string
  canceled: string
  cancel: string
  retry: string
  remove: string
  empty: string
}

/** The task list's parts, for its `ui` prop, `lpConfig({ ui: { taskList } })` and `[data-part]` CSS. */
export type TaskListPart = "root" | "row" | "chip" | "fill" | "icon" | "body" | "line" | "name" | "status" | "phase" | "error" | "action" | "empty"
</script>

<script setup lang="ts">
/*
 * Work in progress that is not a byte count: an import, a backup, a job on a
 * server. LpUploadList's sibling for things with phases instead of sizes, so
 * a folder import does not read "0 B of 0 B".
 *
 *   <LpTaskList :items="backgroundTasks.items" @cancel="backgroundTasks.cancel" @retry="backgroundTasks.retry" @remove="backgroundTasks.remove" />
 *
 * - A row per task: its name, what it is doing now under it ("Copying files ·
 *   142 of 380"), then done, failed with the reason, or canceled.
 * - Without `progress` the chip shimmers while it runs (it is going, how far is
 *   unknown); with it the chip fills from its start edge like an upload.
 * - Cancel while queued or running (when the task can be), Retry after a
 *   failure or a cancel (when it can be), Remove once it is finished. Each is
 *   a named button and is in the row's right-click menu too.
 * - A list to a screen reader; a status line says when a task finishes or fails,
 *   and they are heard the way uploads are.
 */
import { computed, ref, watch, type DeepReadonly } from "vue"
import { useSound } from "../sound/useSound"
import LpButton from "./LpButton.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import LpCollapse from "./LpCollapse.vue"
import LpIcon from "./LpIcon.vue"
import LpLoader from "./LpLoader.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { useAnnounce } from "../composables/useAnnounce"
import { useFocusKeeper } from "../composables/useFocusKeeper"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { rowIn, rowOut } from "../composables/listMotion"
import type { TaskItem } from "../composables/useBackgroundTasks"

const props = defineProps<{
  items: DeepReadonly<TaskItem[]> | TaskItem[]
  labels?: Partial<TaskListLabels>
  /**
   * Class overrides per part: root (the list), row (one task's item), chip (its
   * box), fill (the progress or shimmer behind it), icon (the status glyph),
   * body, line (the name and status row), name, status (the outcome word),
   * phase (what it is doing now), error (the failure line), action (cancel,
   * retry and remove), empty (the line shown when there is nothing).
   */
  ui?: UiOverrides<TaskListPart>
}>()
const emit = defineEmits<{ (e: "cancel", id: string): void; (e: "retry", id: string): void; (e: "remove", id: string): void }>()

const labels = useLabels<TaskListLabels>(
  "taskList",
  {
    list: "Tasks",
    queued: "Waiting",
    running: "Working…",
    done: "Done",
    failed: "Failed",
    canceled: "Canceled",
    cancel: "Cancel {name}",
    retry: "Retry {name}",
    remove: "Remove {name}",
    empty: "Nothing is running",
  },
  () => props.labels,
)
const fill = (text: string, name: string) => text.replace("{name}", name)

const announced = useAnnounce()
const sound = useSound()
const lastStatus = new Map<string, string>()
watch(
  () => props.items.map((i) => [i.id, i.status] as const),
  (list, before) => {
    const said: string[] = []
    let failed = false
    let finished = false
    for (const [id, status] of list) {
      const was = lastStatus.get(id)
      lastStatus.set(id, status)
      if (before === undefined || was === undefined || was === status) continue
      if (status !== "done" && status !== "failed") continue
      if (status === "failed") failed = true
      else finished = true
      const item = props.items.find((i) => i.id === id)
      if (item) said.push(`${item.name}: ${status === "done" ? labels.value.done : labels.value.failed}`)
    }
    if (said.length) announced.say(said.join(". "))
    const inFlight = props.items.some((i) => i.status === "queued" || i.status === "running")
    if (failed) sound.play("error")
    else if (finished) sound.play(inFlight ? "done" : "success")
  },
  { immediate: true },
)

function removeRow(id: string) {
  sound.play("remove")
  emit("remove", id)
}

type Row = DeepReadonly<TaskItem> | TaskItem
const going = (i: Row) => i.status === "queued" || i.status === "running"
const icon = (i: Row) =>
  i.status === "done" ? "lucide:circle-check" : i.status === "failed" ? "lucide:circle-alert" : i.status === "canceled" ? "lucide:circle-slash" : "lucide:circle-dashed"
const tone = (i: Row) => (i.status === "done" ? "text-action" : i.status === "failed" ? "text-danger" : "text-muted")
const known = (i: Row) => typeof i.progress === "number"
const pct = (i: Row) => (i.status === "done" ? 100 : Math.max(0, Math.min(100, (i.progress ?? 0) * 100)))
const phaseLine = (i: Row) => [i.phase, i.detail].filter(Boolean).join(" · ")
const statusWord = (i: Row) =>
  i.status === "queued" ? labels.value.queued : i.status === "done" ? labels.value.done : i.status === "canceled" ? labels.value.canceled : known(i) && i.status === "running" ? `${Math.round(pct(i))}%` : ""

const rowMenu = (i: Row): ContextMenuItemDef[] => [
  ...(going(i) && i.cancelable ? [{ label: fill(labels.value.cancel, i.name), icon: "lucide:x", onSelect: () => emit("cancel", i.id) }] : []),
  ...(!going(i) && i.retryable ? [{ label: fill(labels.value.retry, i.name), icon: "lucide:rotate-cw", onSelect: () => emit("retry", i.id) }] : []),
  ...(!going(i) ? [{ label: fill(labels.value.remove, i.name), icon: "lucide:trash-2", danger: true, onSelect: () => removeRow(i.id) }] : []),
]

const BTN = "shrink-0 text-muted hover:text-ink"
const keep = ref<{ $el: HTMLElement } | null>(null)
useFocusKeeper(() => keep.value?.$el)
const ui = useUi<TaskListPart>(
  "taskList",
  () => ({
    root: "m-0 flex list-none flex-col gap-1 p-0",
    row: "",
    chip: "relative isolate flex items-center gap-3 overflow-hidden rounded-control bg-surface-soft px-2.5 py-2",
    fill: "pointer-events-none absolute inset-y-0 start-0 -z-10 bg-brand-soft transition-[width,opacity] duration-[var(--duration-medium)] ease-[var(--ease-travel)] motion-reduce:transition-none",
    icon: "shrink-0",
    body: "flex min-w-0 flex-1 flex-col gap-0.5",
    line: "flex items-baseline justify-between gap-3 text-sm",
    name: "truncate text-ink",
    status: "shrink-0 text-xs tabular-nums text-muted",
    phase: "m-0 truncate text-xs text-muted",
    error: "m-0 truncate text-xs text-danger",
    action: `${BTN} animate-[fade-in_var(--duration-fast)_var(--ease-emphasized)] motion-reduce:animate-none`,
    empty: "m-0 px-2.5 py-2 text-sm text-muted",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
const empty = computed(() => !props.items.length)
</script>

<template>
  <p v-if="empty" :class="ui.empty" data-part="empty">{{ labels.empty }}</p>
  <TransitionGroup
    v-else
    ref="keep"
    tag="ul"
    v-bind="rest"
    :class="rootClass"
    :aria-label="labels.list"
    :css="false"
    data-lp-task-list
    data-part="root"
    @enter="rowIn"
    @leave="rowOut"
  >
    <li v-for="item in items" :key="item.id" :data-status="item.status" :class="ui.row || undefined" data-part="row">
      <LpContextMenu :items="rowMenu(item)" :title="item.name">
        <div data-part="chip" :class="ui.chip">
          <span
            v-if="known(item) || item.status === 'done'"
            aria-hidden="true"
            data-part="fill"
            :class="[ui.fill, going(item) ? 'opacity-100' : 'opacity-0 delay-[var(--duration-fast)]']"
            :style="{ width: `${pct(item)}%` }"
          />
          <span
            v-else-if="item.status === 'running'"
            aria-hidden="true"
            data-part="fill"
            :class="[ui.fill, 'inset-x-0 w-full bg-transparent lp-task-shimmer']"
            data-lp-progress
          />
          <Transition
            mode="out-in"
            enter-active-class="transition-[opacity,scale] duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
            enter-from-class="opacity-0 scale-50"
            leave-active-class="transition-opacity duration-[var(--duration-fast)]"
            leave-to-class="opacity-0"
          >
            <LpLoader v-if="item.status === 'running'" key="running" size="sm" :class="ui.icon" data-part="icon" />
            <LpIcon v-else :key="icon(item)" :name="icon(item)" :size="18" :class="[ui.icon, tone(item)]" data-part="icon" />
          </Transition>
          <div :class="ui.body" data-part="body">
            <div :class="ui.line" data-part="line">
              <span :class="ui.name" data-part="name">{{ item.name }}</span>
              <span v-if="statusWord(item)" :class="ui.status" data-part="status">{{ statusWord(item) }}</span>
            </div>
            <LpCollapse :open="going(item) && !!phaseLine(item)" fade>
              <p :class="ui.phase" data-part="phase">{{ phaseLine(item) }}</p>
            </LpCollapse>
            <LpCollapse :open="item.status === 'failed'" fade>
              <p :class="ui.error" data-part="error">{{ labels.failed }}{{ item.error ? `: ${item.error}` : "" }}</p>
            </LpCollapse>
          </div>
          <LpButton v-if="going(item) && item.cancelable" variant="ghost" size="xs" square :class="ui.action" data-part="action" :aria-label="fill(labels.cancel, item.name)" :title="fill(labels.cancel, item.name)" @click="emit('cancel', item.id)">
            <LpIcon name="lucide:x" :size="15" />
          </LpButton>
          <LpButton v-if="!going(item) && item.retryable" variant="ghost" size="xs" square :class="ui.action" data-part="action" :aria-label="fill(labels.retry, item.name)" :title="fill(labels.retry, item.name)" @click="emit('retry', item.id)">
            <LpIcon name="lucide:rotate-cw" :size="15" />
          </LpButton>
          <LpButton v-if="!going(item)" variant="ghost" size="xs" square :class="ui.action" data-part="action" :aria-label="fill(labels.remove, item.name)" :title="fill(labels.remove, item.name)" @click="removeRow(item.id)">
            <LpIcon name="lucide:x" :size="15" />
          </LpButton>
        </div>
      </LpContextMenu>
    </li>
  </TransitionGroup>
  <LpLiveRegion :text="announced.text" />
</template>

<style>
.lp-task-shimmer {
  background-image: linear-gradient(90deg, transparent, var(--color-brand-soft), transparent);
  background-size: 50% 100%;
  background-repeat: no-repeat;
  animation: lp-task-shimmer 1.6s var(--ease-travel, ease-in-out) infinite;
}
@keyframes lp-task-shimmer {
  from { background-position: -50% 0; }
  to { background-position: 150% 0; }
}
@media (prefers-reduced-motion: reduce) {
  .lp-task-shimmer { animation: none; background-image: linear-gradient(var(--color-brand-soft), var(--color-brand-soft)); background-size: auto; opacity: 0.4; }
}
</style>
