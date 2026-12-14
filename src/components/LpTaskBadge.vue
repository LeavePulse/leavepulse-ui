<script lang="ts">
/** Wording of LpTaskBadge. `{count}` is how many tasks are going. */
export type TaskBadgeLabels = {
  title: string
  running: string
  idle: string
  clear: string
}

/** The badge's parts, for its `ui` prop, `lpConfig({ ui: { taskBadge } })` and `[data-part]` CSS. */
export type TaskBadgePart = "root" | "count" | "panel" | "header" | "title" | "clear" | "list"
</script>

<script setup lang="ts">
/*
 * Background work, from anywhere in the app: a small button in the header
 * with a spinner and how many tasks are going, and the tasks themselves in a
 * popover (LpTaskList). It reads a task store (the shared `backgroundTasks`
 * unless given another), so work started in a dialog stays here after the
 * dialog closes.
 *
 *   <LpAppShell>
 *     <template #header-actions><LpTaskBadge /></template>
 *   </LpAppShell>
 *
 * Nothing in the store, no button: an app without background work shows
 * nothing. When the last task finishes the spinner turns into a check (or a
 * warning, if one failed) until the list is empty again.
 */
import { computed } from "vue"
import LpButton from "./LpButton.vue"
import LpIcon from "./LpIcon.vue"
import LpLoader from "./LpLoader.vue"
import LpPopover from "./LpPopover.vue"
import LpTaskList, { type TaskListLabels } from "./LpTaskList.vue"
import { useLabels } from "../composables/useLpConfig"
import { useUi, type UiOverrides } from "../composables/useUi"
import { backgroundTasks, type TaskStore } from "../composables/useBackgroundTasks"

const props = defineProps<{
  /** The store to show; the shared `backgroundTasks` by default. */
  store?: TaskStore
  labels?: Partial<TaskBadgeLabels>
  listLabels?: Partial<TaskListLabels>
  /** Classes per part, over the theme's and lpConfig's (see TaskBadgePart). */
  ui?: UiOverrides<TaskBadgePart>
}>()

const ui = useUi<TaskBadgePart>(
  "taskBadge",
  () => ({
    root: "",
    count: "tabular-nums text-xs",
    panel: "flex w-80 max-h-[min(24rem,var(--reka-popover-content-available-height,24rem))] flex-col overflow-hidden p-2",
    header: "flex shrink-0 items-center justify-between gap-2 px-1",
    title: "text-sm font-medium text-ink",
    clear: "",
    list: "min-h-0 flex-1 overflow-y-auto",
  }),
  () => props.ui,
)

const labels = useLabels<TaskBadgeLabels>(
  "taskBadge",
  {
    title: "Background tasks",
    running: "{count} running",
    idle: "Nothing running",
    clear: "Clear finished",
  },
  () => props.labels,
)

const store = computed(() => props.store ?? backgroundTasks)
const items = computed(() => store.value.items)
const active = computed(() => items.value.filter((item) => item.status === "queued" || item.status === "running").length)
const failed = computed(() => items.value.some((item) => item.status === "failed"))
const finished = computed(() => items.value.some((item) => item.status !== "queued" && item.status !== "running"))
const name = computed(() => (active.value ? labels.value.running.replace("{count}", String(active.value)) : labels.value.idle))
</script>

<template>
  <LpPopover v-if="items.length" align="end" :panel-class="ui.panel" :aria-label="labels.title">
    <template #trigger>
      <LpButton variant="ghost" size="sm" :class="ui.root || undefined" :aria-label="`${labels.title}: ${name}`" :title="name" data-lp-task-badge>
        <LpLoader v-if="active" size="sm" />
        <LpIcon v-else :name="failed ? 'lucide:circle-alert' : 'lucide:circle-check'" :size="16" :class="failed ? 'text-danger' : 'text-action'" />
        <span v-if="active" :class="ui.count" data-part="count">{{ active }}</span>
      </LpButton>
    </template>
    <div class="flex min-h-0 flex-1 flex-col gap-2">
      <div :class="ui.header" data-part="header">
        <span :class="ui.title" data-part="title">{{ labels.title }}</span>
        <LpButton v-if="finished" variant="ghost" size="xs" :class="ui.clear || undefined" data-part="clear" @click="store.clearFinished()">{{ labels.clear }}</LpButton>
      </div>
      <LpTaskList
        :items="items"
        :labels="listLabels"
        :class="ui.list"
        data-part="list"
        @cancel="store.cancel"
        @retry="store.retry"
        @remove="store.remove"
      />
    </div>
  </LpPopover>
</template>
