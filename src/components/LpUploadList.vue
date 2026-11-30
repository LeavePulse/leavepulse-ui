<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpUploadList. `{loaded}` and `{total}` are sizes. */
export type UploadListLabels = {
  list: string
  queued: string
  progress: string
  done: string
  failed: string
  canceled: string
  cancel: string
  retry: string
  remove: string
}
</script>

<script setup lang="ts">
/*
 * Files being uploaded, each with its own bar: a world, a modpack, a backup.
 * Pairs with useUploadQueue (which runs them) and LpDropzone (which takes them).
 *
 *   <LpUploadList :items="queue.items" @cancel="queue.cancel" @retry="queue.retry" @remove="queue.remove" />
 *
 * - A row per file: name, size, a bar while it goes ("12 MB of 80 MB"), then
 *   done, failed with the reason (and Retry), or canceled.
 * - Cancel while queued or uploading, Retry after a failure or a cancel,
 *   Remove once it is finished. Each is a named button.
 * - A list to a screen reader; a status line says when a file finishes or fails.
 * - Rows slide in when added and fold away when removed; the icon turns over
 *   into the outcome. A row's right-click menu holds the same actions.
 */
import { useSound } from "../sound/useSound"
import LpButton from "./LpButton.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import { useAnnounce } from "../composables/useAnnounce"
import { useFocusKeeper } from "../composables/useFocusKeeper"
import LpProgress from "./LpProgress.vue"
import { ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { useMergedAttrs } from "../composables/useMergedClass"
import type { UploadItem } from "../composables/useUploadQueue"
import { formatBytes } from "./format"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpCollapse from "./LpCollapse.vue"
import LpIcon from "./LpIcon.vue"
import { rowIn, rowOut } from "../composables/listMotion"

const props = defineProps<{ items: UploadItem[]; labels?: Partial<UploadListLabels> }>()
const emit = defineEmits<{ (e: "cancel", id: string): void; (e: "retry", id: string): void; (e: "remove", id: string): void }>()

const labels = useLabels<UploadListLabels>(
  "uploadList",
  {
    list: "Uploads",
    queued: "Waiting",
    progress: "{loaded} of {total}",
    done: "Uploaded",
    failed: "Failed",
    canceled: "Canceled",
    cancel: "Cancel upload of {name}",
    retry: "Retry {name}",
    remove: "Remove {name}",
  },
  () => props.labels,
)
const locale = useLocale()
const size = (n: number) => formatBytes(n, locale.value)
const fill = (text: string, name: string) => text.replace("{name}", name)

/* What a screen reader is told: a file finishing or failing, not every percent. */
const announced = useAnnounce()
const lastStatus = new Map<string, string>()
/* Two files finishing together are both said: what the watch collects is read out as one line. */
const said: string[] = []
/*
 * Heard too: a failure as an error; the batch finishing (nothing left in
 * flight) as a success; a file done while others still go, quietly. Rows that
 * arrive already finished (a list restored with the page) are neither said
 * nor heard: the first run only learns them.
 */
const sound = useSound()
/* Taking a file off the list is heard as a removal, distinct from a panel closing. */
function removeRow(id: string) {
  sound.play("remove")
  emit("remove", id)
}
watch(
  () => props.items.map((i) => [i.id, i.status] as const),
  (list, before) => {
    let failed = false
    let finished = false
    for (const [id, status] of list) {
      const was = lastStatus.get(id)
      lastStatus.set(id, status)
      if (before === undefined || was === undefined) continue
      if (was === status || (status !== "done" && status !== "error")) continue
      if (status === "error") failed = true
      else finished = true
      const item = props.items.find((i) => i.id === id)
      if (item) said.push(`${item.name}: ${status === "done" ? labels.value.done : labels.value.failed}`)
    }
    if (said.length) announced.say(said.splice(0).join(". "))
    const inFlight = props.items.some((i) => i.status === "queued" || i.status === "uploading")
    if (failed) sound.play("error")
    else if (finished) sound.play(inFlight ? "done" : "success")
  },
  { immediate: true },
)

const icon = (i: UploadItem) =>
  i.status === "done" ? "lucide:circle-check" : i.status === "error" ? "lucide:circle-alert" : i.status === "canceled" ? "lucide:circle-slash" : "lucide:file"
const tone = (i: UploadItem) => (i.status === "done" ? "text-action" : i.status === "error" ? "text-danger" : "text-muted")
const pct = (i: UploadItem) => (i.size ? Math.min(100, (i.loaded / i.size) * 100) : 0)

const rowMenu = (i: UploadItem): ContextMenuItemDef[] => [
  ...(i.status === "queued" || i.status === "uploading" ? [{ label: fill(labels.value.cancel, i.name), icon: "lucide:x", onSelect: () => emit("cancel", i.id) }] : []),
  ...(i.status === "error" || i.status === "canceled" ? [{ label: fill(labels.value.retry, i.name), icon: "lucide:rotate-cw", onSelect: () => emit("retry", i.id) }] : []),
  ...(i.status !== "queued" && i.status !== "uploading" ? [{ label: fill(labels.value.remove, i.name), icon: "lucide:trash-2", danger: true, onSelect: () => removeRow(i.id) }] : []),
]

const BTN = "shrink-0 text-muted hover:text-ink"
// Focus on a control that goes away (removed, disabled) moves to the one now in its place, not to <body>.
const keep = ref<{ $el: HTMLElement } | null>(null)
useFocusKeeper(() => keep.value?.$el)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => "m-0 flex list-none flex-col gap-1 p-0")
</script>

<template>
  <TransitionGroup
    ref="keep"
    tag="ul"
    v-bind="rest"
    :class="rootClass"
    :aria-label="labels.list"
    :css="false"
    data-lp-upload-list
    @enter="rowIn"
    @leave="rowOut"
  >
    <!-- The row is the group's child itself (a menu wrapper around it is not one element, and could not be animated). -->
    <li v-for="item in items" :key="item.id" :data-status="item.status" data-part="row">
    <LpContextMenu :items="rowMenu(item)" :title="item.name">
    <div class="flex items-center gap-3 rounded-control px-2 py-2">
      <Transition
        mode="out-in"
        enter-active-class="transition-[opacity,scale] duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
        enter-from-class="opacity-0 scale-50"
        leave-active-class="transition-opacity duration-[var(--duration-fast)]"
        leave-to-class="opacity-0"
      >
        <LpIcon :key="icon(item)" :name="icon(item)" :size="18" class="shrink-0" :class="tone(item)" />
      </Transition>
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <div class="flex items-baseline justify-between gap-3 text-sm">
          <span class="truncate text-ink">{{ item.name }}</span>
          <Transition
            mode="out-in"
            enter-active-class="transition-[opacity,translate] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
            enter-from-class="opacity-0 translate-y-0.5"
            leave-active-class="transition-opacity duration-[var(--duration-fast)] motion-reduce:transition-none"
            leave-to-class="opacity-0"
          >
            <span :key="item.status === 'uploading' ? 'up' : item.status" class="shrink-0 text-xs tabular-nums text-muted">
              <template v-if="item.status === 'uploading'">{{ labels.progress.replace("{loaded}", size(item.loaded)).replace("{total}", size(item.size)) }}</template>
              <template v-else-if="item.status === 'queued'">{{ labels.queued }} · {{ size(item.size) }}</template>
              <template v-else-if="item.status === 'done'">{{ size(item.size) }}</template>
              <template v-else-if="item.status === 'canceled'">{{ labels.canceled }}</template>
            </span>
          </Transition>
        </div>
        <!-- The bar folds away once the file is through (it fills first), the error folds in. -->
        <LpCollapse :open="item.status === 'uploading' || item.status === 'queued'" fade>
          <LpProgress :value="pct(item)" class="h-1" :animate-on-mount="false" aria-hidden="true" />
        </LpCollapse>
        <LpCollapse :open="item.status === 'error'" fade>
          <p class="m-0 truncate text-xs text-danger">{{ labels.failed }}{{ item.error ? `: ${item.error}` : "" }}</p>
        </LpCollapse>
      </div>
      <LpButton variant="ghost" size="xs" square v-if="item.status === 'queued' || item.status === 'uploading'" :class="[BTN, 'animate-[fade-in_var(--duration-fast)_var(--ease-emphasized)] motion-reduce:animate-none']" :aria-label="fill(labels.cancel, item.name)" :title="fill(labels.cancel, item.name)" @click="emit('cancel', item.id)">
        <LpIcon name="lucide:x" :size="15" />
      </LpButton>
      <LpButton variant="ghost" size="xs" square v-if="item.status === 'error' || item.status === 'canceled'" :class="[BTN, 'animate-[fade-in_var(--duration-fast)_var(--ease-emphasized)] motion-reduce:animate-none']" :aria-label="fill(labels.retry, item.name)" :title="fill(labels.retry, item.name)" @click="emit('retry', item.id)">
        <LpIcon name="lucide:rotate-cw" :size="15" />
      </LpButton>
      <LpButton variant="ghost" size="xs" square v-if="item.status !== 'queued' && item.status !== 'uploading'" :class="[BTN, 'animate-[fade-in_var(--duration-fast)_var(--ease-emphasized)] motion-reduce:animate-none']" :aria-label="fill(labels.remove, item.name)" :title="fill(labels.remove, item.name)" @click="removeRow(item.id)">
        <LpIcon name="lucide:trash-2" :size="15" />
      </LpButton>
    </div>
    </LpContextMenu>
    </li>
  </TransitionGroup>
  <LpLiveRegion :text="announced.text" />
</template>
