<script lang="ts">
/** The parts of the refused-files row, which a host names among its own. */
export type FileRefusalsPart = "refusals" | "refused"

/** Wording of a refused file, and of the attach limit. */
export type FileRefusalsLabels = {
  /** A refused file over `maxBytes`. `{name}`, `{size}` and `{limit}`. */
  tooBig: string
  /** A refused file not of an `accept`ed kind. `{name}`. */
  wrongType: string
  /** A refused file with no room left under `maxFiles`. `{name}` and `{limit}`. */
  tooMany: string
  /** The paperclip's tip once `maxFiles` is reached. `{limit}`. */
  full: string
  /** Said when more files are attached than `maxFiles` allows (the limit was lowered). `{n}` and `{limit}`. */
  overLimit: string
}

export const FILE_REFUSALS_LABELS: FileRefusalsLabels = {
  tooBig: "{name} is too big: {size}, up to {limit}",
  wrongType: "{name} is not a kind of file this takes",
  tooMany: "{name}: no room, the file limit is {limit}",
  full: "File limit reached: {limit}",
  overLimit: "File limit is {limit}: {n} over it",
}

/* The row's own classes, shared by every host; a host places it (its `refusals` class). */
export const FILE_REFUSALS_UI: Record<FileRefusalsPart, string> = {
  refusals: "pointer-events-none absolute inset-x-3 bottom-2 z-10 m-0 flex list-none flex-wrap justify-center gap-1.5 p-0",
  refused: "inline-flex max-w-full items-center gap-1 rounded-full border border-danger/30 bg-danger-soft px-2 py-0.5 text-xs text-danger",
}
</script>

<script setup lang="ts">
/*
 * Files turned away, shown where they were dropped: each one a small chip with
 * the reason that drops in, shakes its head, waits to be read and falls out of
 * the place, and the reason read out too (useAnnounce). Internal; LpDropzone
 * and every place files are attached to (LpTextarea, LpChatComposer, the rich
 * editor's field) show their refusals through it, so a file too big, of the
 * wrong kind or past `maxFiles` is never dropped in silence.
 *
 *   <FileRefusals ref="refusals" :ui="ui" :max-bytes="maxBytes" :max-files="maxFiles" />
 *   onRejected: (list) => refusals.value?.show(list)
 *
 * The host is `position: relative`; the row sits on its bottom edge (the
 * `refusals` class). A few chips at most: thirty refused files are said in
 * full but do not bury the place. Reduced motion: the chip stands still for
 * the same time, then goes.
 */
import { computed, ref } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { useAnnounce } from "../composables/useAnnounce"
import { durationToken } from "../composables/easing"
import type { FileRejection } from "../composables/useFileDrop"
import { formatBytes } from "./format"
import LpIcon from "./LpIcon.vue"
import LpLiveRegion from "./LpLiveRegion.vue"

const props = defineProps<{
  /** The resolved part classes; by default the kit's. */
  ui?: Partial<Record<FileRefusalsPart, string>>
  labels?: Partial<FileRefusalsLabels>
  maxBytes?: number
  maxFiles?: number
}>()

const text = useLabels<FileRefusalsLabels>("fileRefusals", FILE_REFUSALS_LABELS, () => props.labels)
const cls = (part: FileRefusalsPart) => props.ui?.[part] ?? FILE_REFUSALS_UI[part]
const locale = useLocale()
const said = useAnnounce()
const live = ref<{ $el?: Element } | null>(null)

const items = ref<{ id: number; reason: string }[]>([])
let seq = 0

function reasonOf({ file, cause }: FileRejection): string {
  const template = cause === "size" ? text.value.tooBig : cause === "count" ? text.value.tooMany : text.value.wrongType
  return template
    .replace("{name}", file.name)
    .replace("{size}", formatBytes(file.size, locale.value))
    .replace("{limit}", cause === "count" ? String(props.maxFiles ?? 0) : formatBytes(props.maxBytes ?? 0, locale.value))
}

/** Shows and says why these files were turned away. */
function show(list: FileRejection[]) {
  if (!list.length) return
  const added = list.map((rejection) => ({ id: seq++, reason: reasonOf(rejection) }))
  items.value = [...items.value, ...added].slice(-3)
  said.say(added.map((item) => item.reason).join(". "))
  // The animation's end removes a chip; this covers reduced motion, where it
  // stands still for the same time instead.
  const life = durationToken("duration-slow", 320, (live.value?.$el as HTMLElement | undefined) ?? undefined) * 8 + 100
  for (const item of added) setTimeout(() => gone(item.id), life)
}
function gone(id: number) {
  items.value = items.value.filter((item) => item.id !== id)
}

/** Says that `n` files are over the limit of `limit` (it was lowered under them). */
function overLimit(n: number, limit: number) {
  said.say(text.value.overLimit.replace("{n}", String(n)).replace("{limit}", String(limit)))
}

/** Takes every chip away now (a menu's "Clear refused files"). */
function clear() {
  items.value = []
}

defineExpose({ show, overLimit, clear, count: computed(() => items.value.length) })
</script>

<template>
  <!-- Seen here, heard through the live region. -->
  <ul v-if="items.length" aria-hidden="true" :class="cls('refusals')" data-part="refusals" data-lp-file-refusals>
    <li
      v-for="item in items"
      :key="item.id"
      data-part="refused"
      :class="['lp-file-refused', cls('refused')]"
      @animationend="gone(item.id)"
    >
      <LpIcon name="lucide:circle-alert" :size="13" class="shrink-0" />
      <span class="truncate">{{ item.reason }}</span>
    </li>
  </ul>
  <LpLiveRegion ref="live" :text="said.text" />
</template>

<style>
/* A refused file: it drops in, shakes its head, waits to be read, and falls
   out of the place. Long enough to read the reason (about 2.5s at the default
   tokens); its end is what removes it. */
.lp-file-refused {
  animation: lp-file-refuse calc(var(--duration-slow) * 8) linear both;
}
@keyframes lp-file-refuse {
  0% {
    opacity: 0;
    transform: translateY(-10px) scale(0.9);
    animation-timing-function: var(--ease-spring);
  }
  8% {
    opacity: 1;
    transform: none;
    animation-timing-function: var(--ease-emphasized);
  }
  12% { transform: translateX(-6px); }
  16% { transform: translateX(5px); }
  20% { transform: translateX(-4px); }
  24% { transform: translateX(2px); }
  28% { transform: none; }
  84% {
    opacity: 1;
    transform: none;
    animation-timing-function: ease-in;
  }
  100% {
    opacity: 0;
    transform: translateY(22px) rotate(7deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  /* Still there long enough to read, then gone: no shake, no fall. */
  .lp-file-refused {
    animation: none;
  }
}
</style>
