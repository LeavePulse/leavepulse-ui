<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/**
 * Wording of LpUploadList. In `progress` `{loaded}` and `{total}` are sizes;
 * in `chunks` `{done}` and `{total}` are counts of a chunked upload's chunks.
 */
export type UploadListLabels = {
  list: string
  queued: string
  progress: string
  /** A chunked upload's progress. */
  chunks: string
  /** The tag on an upload that continued one interrupted before (a reload, a drop). */
  resumed: string
  /** A chunk failed and waits to be sent again. */
  retrying: string
  done: string
  failed: string
  canceled: string
  cancel: string
  retry: string
  remove: string
}

/** The upload list's parts, for its `ui` prop, `lpConfig({ ui: { uploadList } })` and `[data-part]` CSS. */
export type UploadListPart = "root" | "row" | "chip" | "fill" | "icon" | "body" | "line" | "name" | "status" | "badge" | "error" | "action"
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
 * - Each file is a chip that flies in on a spring (bounce 40: it overshoots
 *   its place a little and settles) as its row opens, and folds away when
 *   removed. While it sends, the chip fills with the brand tint from its
 *   start edge as far as it has got; once through the fill fades. The icon
 *   turns over into the outcome. A row's right-click menu holds the same actions.
 * - A chunked upload (useUploadQueue `chunked`) counts chunks instead of bytes
 *   ("5 of 12 chunks"), says "Reconnecting" while a dropped chunk waits for
 *   its retry, and carries a "Resumed" tag when it continued an upload
 *   interrupted before; the row has `data-resumed` and `data-retrying` then.
 */
import { useSound } from "../sound/useSound"
import LpButton from "./LpButton.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import { useAnnounce } from "../composables/useAnnounce"
import { useFocusKeeper } from "../composables/useFocusKeeper"
import { ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import type { UploadItem } from "../composables/useUploadQueue"
import { formatBytes } from "./format"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpCollapse from "./LpCollapse.vue"
import LpIcon from "./LpIcon.vue"
import { paced } from "../composables/motionLevel"
import { rowOut } from "../composables/listMotion"
import { springEasing } from "../composables/useSpring"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import { isHTMLElement } from "../composables/realm"

const props = defineProps<{
  items: UploadItem[]
  labels?: Partial<UploadListLabels>
  /**
   * Class overrides per part: root (the list), row (one file's item), chip (its
   * box), fill (the progress behind it), icon (the status glyph), body (the name and
   * error column), line (the name and status row), name, status (sizes, chunks, waiting,
   * canceled), badge (the "Resumed" tag), error (the failure line), action (the
   * cancel, retry and remove buttons).
   */
  ui?: UiOverrides<UploadListPart>
}>()
const emit = defineEmits<{ (e: "cancel", id: string): void; (e: "retry", id: string): void; (e: "remove", id: string): void }>()

const labels = useLabels<UploadListLabels>(
  "uploadList",
  {
    list: "Uploads",
    queued: "Waiting",
    progress: "{loaded} of {total}",
    chunks: "{done} of {total} chunks",
    resumed: "Resumed",
    retrying: "Reconnecting…",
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
/* An upload that picks up where it stopped is said once as it does (it would otherwise look like a jump). */
const resumedNow = new Set<string>()
watch(
  () => props.items.filter((i) => i.status === "uploading" && (i.resumed ?? 0) > 0).map((i) => i.id),
  (ids) => {
    const now = new Set(ids)
    for (const id of resumedNow) if (!now.has(id)) resumedNow.delete(id)
    const fresh = ids.filter((id) => !resumedNow.has(id))
    for (const id of fresh) resumedNow.add(id)
    const names = fresh.map((id) => props.items.find((i) => i.id === id)?.name).filter(Boolean)
    if (names.length) announced.say(names.map((n) => `${n}: ${labels.value.resumed}`).join(". "))
  },
)

const icon =(i: UploadItem) =>
  i.status === "done" ? "lucide:circle-check" : i.status === "error" ? "lucide:circle-alert" : i.status === "canceled" ? "lucide:circle-slash" : "lucide:file"
const tone = (i: UploadItem) => (i.status === "done" ? "text-action" : i.status === "error" ? "text-danger" : "text-muted")
const pct = (i: UploadItem) => (i.size ? Math.min(100, (i.loaded / i.size) * 100) : 0)

const rowMenu = (i: UploadItem): ContextMenuItemDef[] => [
  ...(i.status === "queued" || i.status === "uploading" ? [{ label: fill(labels.value.cancel, i.name), icon: "lucide:x", onSelect: () => emit("cancel", i.id) }] : []),
  ...(i.status === "error" || i.status === "canceled" ? [{ label: fill(labels.value.retry, i.name), icon: "lucide:rotate-cw", onSelect: () => emit("retry", i.id) }] : []),
  ...(i.status !== "queued" && i.status !== "uploading" ? [{ label: fill(labels.value.remove, i.name), icon: "lucide:trash-2", danger: true, onSelect: () => removeRow(i.id) }] : []),
]

/*
 * A row opens by its height while its chip flies in from above on a bounce-40
 * spring, sampled once into a CSS curve: one animation per chip, no frame
 * loop. Not rowIn: its overflow clip would cut off the overshoot, which is
 * the part that makes it a spring.
 */
const FLY = springEasing(40)
function chipIn(el: Element, done: () => void) {
  const row = el as HTMLElement
  const chip = row.querySelector("[data-part=chip]")
  if (!isHTMLElement(chip) || prefersReducedMotion(row.ownerDocument.defaultView ?? undefined)) return done()
  row.animate([{ height: "0px" }, { height: `${row.offsetHeight}px` }], {
    duration: durationToken("duration-medium", 220, row),
    easing: easingToken("ease-emphasized", undefined, row),
  })
  chip
    .animate(
      [
        { transform: "translateY(-14px) scale(0.94)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: paced(FLY.duration), easing: FLY.easing },
    )
    .finished.then(done, done)
}

const sending = (i: UploadItem) => i.status === "uploading" || i.status === "queued"
/* Counted in chunks once there is more than one; a one-chunk file reads as bytes like any other. */
const chunked = (i: UploadItem) => (i.chunks ?? 0) > 1
const bytes = (i: UploadItem) => labels.value.progress.replace("{loaded}", size(i.loaded)).replace("{total}", size(i.size))
/* The status line swaps (fading) between states, not on every count. */
const statusKey = (i: UploadItem) => (i.status !== "uploading" ? i.status : i.retrying ? "retry" : "up")

const BTN = "shrink-0 text-muted hover:text-ink"
// Focus on a control that goes away (removed, disabled) moves to the one now in its place, not to <body>.
const keep = ref<{ $el: HTMLElement } | null>(null)
useFocusKeeper(() => keep.value?.$el)
const ui = useUi<UploadListPart>(
  "uploadList",
  () => ({
    root: "m-0 flex list-none flex-col gap-1 p-0",
    row: "",
    chip: "relative isolate flex items-center gap-3 overflow-hidden rounded-control bg-surface-soft px-2.5 py-2",
    fill: "pointer-events-none absolute inset-y-0 start-0 -z-10 bg-brand-soft transition-[width,opacity] duration-[var(--duration-medium)] ease-[var(--ease-travel)] motion-reduce:transition-none",
    icon: "shrink-0",
    body: "flex min-w-0 flex-1 flex-col gap-1",
    line: "flex items-baseline justify-between gap-3 text-sm",
    name: "truncate text-ink",
    status: "flex shrink-0 items-baseline gap-1.5 text-xs tabular-nums text-muted",
    badge:
      "rounded-pill bg-brand-soft px-1.5 text-[0.6875rem] font-medium text-brand animate-[fade-in_var(--duration-medium)_var(--ease-emphasized)] motion-reduce:animate-none",
    error: "m-0 truncate text-xs text-danger",
    action: `${BTN} animate-[fade-in_var(--duration-fast)_var(--ease-emphasized)] motion-reduce:animate-none`,
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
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
    data-part="root"
    @enter="chipIn"
    @leave="rowOut"
  >
    <!-- The row is the group's child itself (a menu wrapper around it is not one element, and could not be animated). -->
    <li
      v-for="item in items"
      :key="item.id"
      :data-status="item.status"
      :data-resumed="item.resumed ? '' : undefined"
      :data-retrying="item.status === 'uploading' && item.retrying ? '' : undefined"
      :class="ui.row || undefined"
      data-part="row"
    >
    <LpContextMenu :items="rowMenu(item)" :title="item.name">
    <div data-part="chip" :class="ui.chip">
      <!-- The progress fill: from the start edge as far as the file has got. -->
      <span
        aria-hidden="true"
        data-part="fill"
        :class="[ui.fill, sending(item) ? 'opacity-100' : 'opacity-0 delay-[var(--duration-fast)]']"
        :style="{ width: `${item.status === 'done' ? 100 : pct(item)}%` }"
      />
      <Transition
        mode="out-in"
        enter-active-class="transition-[opacity,scale] duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
        enter-from-class="opacity-0 scale-50"
        leave-active-class="transition-opacity duration-[var(--duration-fast)]"
        leave-to-class="opacity-0"
      >
        <LpIcon :key="icon(item)" :name="icon(item)" :size="18" :class="[ui.icon, tone(item)]" data-part="icon" />
      </Transition>
      <div :class="ui.body" data-part="body">
        <div :class="ui.line" data-part="line">
          <span :class="ui.name" data-part="name">{{ item.name }}</span>
          <Transition
            mode="out-in"
            enter-active-class="transition-[opacity,translate] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
            enter-from-class="opacity-0 translate-y-0.5"
            leave-active-class="transition-opacity duration-[var(--duration-fast)] motion-reduce:transition-none"
            leave-to-class="opacity-0"
          >
            <span :key="statusKey(item)" :class="ui.status" data-part="status" :title="item.status === 'uploading' && chunked(item) ? bytes(item) : undefined">
              <span v-if="item.status === 'uploading' && item.resumed" :class="ui.badge" data-part="badge">{{ labels.resumed }}</span>
              <template v-if="item.status === 'uploading' && item.retrying">{{ labels.retrying }}</template>
              <template v-else-if="item.status === 'uploading' && chunked(item)">{{ labels.chunks.replace("{done}", String(item.chunksDone ?? 0)).replace("{total}", String(item.chunks)) }}</template>
              <template v-else-if="item.status === 'uploading'">{{ bytes(item) }}</template>
              <template v-else-if="item.status === 'queued'">{{ labels.queued }} · {{ size(item.size) }}</template>
              <template v-else-if="item.status === 'done'">{{ size(item.size) }}</template>
              <template v-else-if="item.status === 'canceled'">{{ labels.canceled }}</template>
            </span>
          </Transition>
        </div>
        <!-- The error folds in under the name. -->
        <LpCollapse :open="item.status === 'error'" fade>
          <p :class="ui.error" data-part="error">{{ labels.failed }}{{ item.error ? `: ${item.error}` : "" }}</p>
        </LpCollapse>
      </div>
      <LpButton variant="ghost" size="xs" square v-if="item.status === 'queued' || item.status === 'uploading'" :class="ui.action" data-part="action" :aria-label="fill(labels.cancel, item.name)" :title="fill(labels.cancel, item.name)" @click="emit('cancel', item.id)">
        <LpIcon name="lucide:x" :size="15" />
      </LpButton>
      <LpButton variant="ghost" size="xs" square v-if="item.status === 'error' || item.status === 'canceled'" :class="ui.action" data-part="action" :aria-label="fill(labels.retry, item.name)" :title="fill(labels.retry, item.name)" @click="emit('retry', item.id)">
        <LpIcon name="lucide:rotate-cw" :size="15" />
      </LpButton>
      <LpButton variant="ghost" size="xs" square v-if="item.status !== 'queued' && item.status !== 'uploading'" :class="ui.action" data-part="action" :aria-label="fill(labels.remove, item.name)" :title="fill(labels.remove, item.name)" @click="removeRow(item.id)">
        <LpIcon name="lucide:trash-2" :size="15" />
      </LpButton>
    </div>
    </LpContextMenu>
    </li>
  </TransitionGroup>
  <LpLiveRegion :text="announced.text" />
</template>
