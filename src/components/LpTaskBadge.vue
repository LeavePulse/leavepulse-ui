<script lang="ts">
/** Wording of LpTaskBadge. `{count}` is how many tasks are going. */
export type TaskBadgeLabels = {
  title: string
  running: string
  idle: string
  clear: string
}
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
import { backgroundTasks, type TaskStore } from "../composables/useBackgroundTasks"

const props = defineProps<{
  /** The store to show; the shared `backgroundTasks` by default. */
  store?: TaskStore
  labels?: Partial<TaskBadgeLabels>
  listLabels?: Partial<TaskListLabels>
}>()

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
  <LpPopover v-if="items.length" align="end" panel-class="flex w-80 max-h-[min(24rem,var(--reka-popover-content-available-height,24rem))] flex-col overflow-hidden p-2" :aria-label="labels.title">
    <template #trigger>
      <LpButton variant="ghost" size="sm" :aria-label="`${labels.title}: ${name}`" :title="name" data-lp-task-badge>
        <LpLoader v-if="active" size="sm" />
        <LpIcon v-else :name="failed ? 'lucide:circle-alert' : 'lucide:circle-check'" :size="16" :class="failed ? 'text-danger' : 'text-action'" />
        <span v-if="active" class="tabular-nums text-xs">{{ active }}</span>
      </LpButton>
    </template>
    <div class="flex min-h-0 flex-1 flex-col gap-2">
      <div class="flex shrink-0 items-center justify-between gap-2 px-1">
        <span class="text-sm font-medium text-ink">{{ labels.title }}</span>
        <LpButton v-if="finished" variant="ghost" size="xs" @click="store.clearFinished()">{{ labels.clear }}</LpButton>
      </div>
      <LpTaskList
        :items="items"
        :labels="listLabels"
        class="min-h-0 flex-1 overflow-y-auto"
        @cancel="store.cancel"
        @retry="store.retry"
        @remove="store.remove"
      />
    </div>
  </LpPopover>
</template>
