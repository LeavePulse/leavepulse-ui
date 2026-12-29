<script setup lang="ts">
/*
 * Trim and shrink a video on the person's own machine before it is uploaded.
 *
 *   <LpVideoCompress :file="file" @done="(out) => upload(out)" @skip="upload(file)" />
 *
 * - The picture plays from a local object URL, so nothing is sent while the
 *   person trims; LpVideoTrim does the trimming.
 * - A preset picks the height and bitrate, or a target size ("fit for a chat"),
 *   and the line under it estimates the result against the original.
 * - "Shrink" encodes with `transcodeVideo` (WebCodecs, hardware where there is
 *   some) with a progress bar and a cancel; `done` hands the new MP4 back.
 *   "Upload as is" emits `skip`: the original goes, untouched.
 * - `transcoder` replaces what reads, estimates and encodes, whole or in part
 *   (a server, ffmpeg in WebAssembly, a desktop shell), for one compressor or
 *   for the app with `lpConfig({ media: { transcoder } })`.
 * - A browser without a video encoder only offers `skip`, and says why.
 */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue"

import { useLocale } from "../composables/useLocale"
import type { MediaInput } from "../composables/mediaInput"
import { useLabels, useLpConfig } from "../composables/useLpConfig"
import {
  clipLength,
  transcoderOf,
  type TranscodeVideoOptions,
  type VideoInfo,
  type VideoTranscoder,
} from "../composables/videoTranscode"
import { formatBytes } from "./format"
import LpButton from "./LpButton.vue"
import LpCollapse from "./LpCollapse.vue"
import LpProgress from "./LpProgress.vue"
import LpSegmented from "./LpSegmented.vue"
import LpVideoTrim from "./LpVideoTrim.vue"
import type { StillSource } from "./videoFrames"
import type { TimeRange } from "./videoTrim"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useUi, type UiOverrides } from "../composables/useUi"

/** The compressor's parts, for its `ui` prop, `lpConfig({ ui: { videoCompress } })` and `[data-part]` CSS. */
export type VideoCompressPart = "root" | "trim" | "quality" | "label" | "presets" | "estimate" | "note" | "error" | "progress" | "progressLabel" | "actions"

/** Wording of the compressor. `{size}`, `{original}`, `{percent}` and `{error}` are filled in. */
export type VideoCompressLabels = {
  original: string
  p1080: string
  p720: string
  p480: string
  fit: string
  quality: string
  estimate: string
  probing: string
  shrink: string
  skip: string
  encoding: string
  cancel: string
  unsupported: string
  failed: string
  bigger: string
}

export interface VideoCompressPreset {
  key: string
  label: string
  maxHeight?: number | null
  targetBytes?: number | null
  videoBitrate?: number | null
}

const props = withDefaults(
  defineProps<{
    file: File
    /** The presets offered; the default set is original, 1080p, 720p, 480p and "fits 10 MB". */
    presets?: VideoCompressPreset[]
    /** What reads, estimates and encodes; a part left out is the browser's own. */
    transcoder?: Partial<VideoTranscoder>
    /** What the picture plays when the browser cannot play the file itself: a proxy, the app's decoder. */
    media?: MediaInput
    /** The timeline's stills, as LpVideoTrim takes them. */
    stills?: StillSource
    /** The size of the default "fits" preset, in bytes (default 10 MB). */
    fitBytes?: number
    /** The longest clip allowed, in seconds. */
    maxClip?: number
    disabled?: boolean
    labels?: Partial<VideoCompressLabels>
    /**
     * Class overrides per part: root, trim (the LpVideoTrim), quality (the preset
     * section), label (its heading), presets (the preset switch), estimate (the size
     * line), note (the line shown when the browser cannot encode), error, progress
     * (the encoding bar's block), progressLabel, actions (the button row).
     */
    ui?: UiOverrides<VideoCompressPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): Reset trim, the
     * Quality presets, Cancel while encoding. False leaves the browser's own
     * menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the compressor's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { ui: undefined, transcoder: undefined, media: undefined, stills: undefined, fitBytes: 10 * 1024 * 1024, presets: undefined, maxClip: undefined, labels: () => ({}), menu: true },
)

const preset = defineModel<string>("preset", { default: "p720" })

defineSlots<{
  /** In place of the trimmer: another one, or nothing. `range` is the part kept, null for the whole. */
  trim?(props: { file: File; range: TimeRange | null; setRange: (range: TimeRange | null) => void; disabled: boolean }): unknown
  /** In place of the buttons. `shrink` does nothing while `ready` is false. */
  actions?(props: { shrink: () => void; skip: () => void; cancel: () => void; busy: boolean; ready: boolean }): unknown
}>()

const emit = defineEmits<{
  (e: "done", file: File, info: { range: TimeRange; preset: string }): void
  (e: "skip"): void
  (e: "busy", value: boolean): void
}>()

const text = useLabels<VideoCompressLabels>(
  "videoCompress",
  {
    original: "Original",
    p1080: "1080p",
    p720: "720p",
    p480: "480p",
    /** `{size}` is replaced by the target size. */
    fit: "Fits {size}",
    quality: "Quality",
    /** `{size}` and `{original}` are replaced by sizes; the size is a ceiling, simple pictures come out smaller. */
    estimate: "Up to about {size} instead of {original}",
    probing: "Reading the video…",
    shrink: "Shrink",
    skip: "Upload as is",
    /** `{percent}` is replaced by a number. */
    encoding: "Encoding on this device… {percent}%",
    cancel: "Cancel",
    unsupported: "This browser can't encode video, so the original will be uploaded.",
    /** `{error}` is replaced by the reason. */
    failed: "Couldn't encode: {error}",
    bigger: "The result wouldn't be smaller, so the original is better.",
  },
  () => props.labels,
)

const config = useLpConfig()
const coder = computed(() => transcoderOf(props.transcoder ?? config.value.media?.transcoder))
const locale = useLocale()
const size = (bytes: number) => formatBytes(bytes, locale.value)

const choices = computed<VideoCompressPreset[]>(() => props.presets ?? [
  { key: "original", label: text.value.original },
  { key: "p1080", label: text.value.p1080, maxHeight: 1080 },
  { key: "p720", label: text.value.p720, maxHeight: 720 },
  { key: "p480", label: text.value.p480, maxHeight: 480 },
  { key: "fit", label: text.value.fit.replace("{size}", size(props.fitBytes)), maxHeight: 720, targetBytes: props.fitBytes },
])

const info = shallowRef<VideoInfo | null>(null)
const supported = ref<boolean | null>(null)
const range = ref<TimeRange | null>(null)
const progress = ref<number | null>(null)
const error = ref("")
let controller: AbortController | null = null

function load(file: File): void {
  info.value = null
  range.value = null
  error.value = ""
  void coder.value.probe(file).then(
    (found) => { if (props.file === file) info.value = found },
    (cause: unknown) => { if (props.file === file) error.value = text.value.failed.replace("{error}", cause instanceof Error ? cause.message : String(cause)) },
  )
}

onMounted(() => {
  watch(coder, async (now) => {
    const ok = await Promise.resolve(now.available()).catch(() => false)
    if (now === coder.value) supported.value = ok
  }, { immediate: true })
})
watch(() => props.file, load, { immediate: true })
onBeforeUnmount(() => {
  controller?.abort()
})

const chosen = computed(() => choices.value.find((p) => p.key === preset.value) ?? choices.value[0])

const options = computed<TranscodeVideoOptions>(() => ({
  range: range.value,
  maxHeight: chosen.value?.maxHeight ?? null,
  targetBytes: chosen.value?.targetBytes ?? null,
  videoBitrate: chosen.value?.videoBitrate ?? null,
}))

const estimate = computed(() => (info.value ? coder.value.estimate(info.value, options.value) : null))

const trimmed = computed(() => {
  const found = info.value
  return !!found && clipLength(found.duration, range.value) < found.duration - 0.05
})

const worthIt = computed(() => !!info.value && (estimate.value === null || estimate.value < props.file.size * 0.95 || trimmed.value))

const estimateLine = computed(() => {
  if (!info.value) return text.value.probing
  // An encoder that cannot tell beforehand: nothing to say.
  if (estimate.value === null) return ""
  if (!worthIt.value) return text.value.bigger
  return text.value.estimate.replace("{size}", size(estimate.value)).replace("{original}", size(props.file.size))
})

const busy = computed(() => progress.value !== null)
watch(busy, (value) => emit("busy", value))

const ready = computed(() => supported.value !== false && !props.disabled && worthIt.value)
async function shrink(): Promise<void> {
  if (busy.value || !ready.value || !info.value) return
  controller = new AbortController()
  progress.value = 0
  error.value = ""
  try {
    const out = await coder.value.transcode(props.file, {
      ...options.value,
      onProgress: (fraction) => (progress.value = fraction),
      signal: controller.signal,
    })
    emit("done", out, { range: range.value ?? [0, info.value.duration], preset: preset.value })
  } catch (cause) {
    if (!(cause instanceof Error || cause instanceof DOMException) || cause.name !== "AbortError") {
      error.value = text.value.failed.replace("{error}", cause instanceof Error ? cause.message : String(cause))
    }
  } finally {
    progress.value = null
    controller = null
  }
}

function cancel(): void {
  controller?.abort()
}

function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  const l = m.labels.value
  if (busy.value) return [{ label: text.value.cancel, icon: "lucide:circle-x", onSelect: cancel }]
  const locked = !!props.disabled
  return [
    { label: l.resetTrim, icon: "lucide:scissors", disabled: locked || !trimmed.value, onSelect: () => (range.value = null) },
    ...(supported.value === false
      ? []
      : [{
          label: text.value.quality,
          icon: "lucide:gauge",
          disabled: locked,
          children: m.choiceItems(choices.value.map((p) => ({ value: p.key, label: p.label })), (key) => key === preset.value, (key) => (preset.value = key)),
        }]),
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu) ? target : null
  },
  (m) => joinMenus(menuFor(m), props.menuItems),
)

const percent = computed(() => Math.round((progress.value ?? 0) * 100))

const ui = useUi<VideoCompressPart>(
  "videoCompress",
  () => ({
    root: "flex flex-col gap-4",
    trim: "",
    quality: "flex flex-col gap-2",
    label: "text-xs font-medium text-muted",
    presets: "max-w-full overflow-x-auto",
    estimate: "text-sm text-muted",
    note: "text-sm text-muted",
    error: "text-sm text-danger",
    progress: "flex flex-col gap-1.5",
    progressLabel: "text-xs text-muted",
    actions: "flex flex-wrap justify-end gap-2",
  }),
  () => props.ui,
)
</script>

<template>
  <div :class="ui.root" data-lp-video-compress data-part="root" @contextmenu="menuHost.onContextMenu">
    <slot name="trim" :file="file" :range="range" :set-range="(next: TimeRange | null) => (range = next)" :disabled="disabled || busy">
      <LpVideoTrim v-model:range="range" :src="media ?? file" :stills="stills" :max-clip="maxClip" :disabled="disabled || busy" :class="ui.trim || undefined" data-part="trim" />
    </slot>
    <div v-if="supported !== false" :class="ui.quality" data-part="quality">
      <span :class="ui.label" data-part="label">{{ text.quality }}</span>
      <LpSegmented
        v-model="preset"
        :options="choices.map((p) => ({ value: p.key, label: p.label }))"
        :disabled="disabled || busy"
        size="sm"
        :class="ui.presets"
        data-part="presets"
      />
      <p :class="ui.estimate" data-part="estimate" aria-live="polite">{{ estimateLine }}</p>
    </div>
    <p v-else :class="ui.note" data-part="note">{{ text.unsupported }}</p>
    <LpCollapse :open="!!error">
      <p :class="ui.error" data-part="error" role="alert">{{ error }}</p>
    </LpCollapse>
    <LpCollapse :open="busy">
      <div :class="ui.progress" data-part="progress">
        <LpProgress :value="percent" :max="100" />
        <span :class="ui.progressLabel" data-part="progressLabel" aria-live="polite">{{ text.encoding.replace("{percent}", String(percent)) }}</span>
      </div>
    </LpCollapse>
    <div :class="ui.actions" data-part="actions">
      <slot name="actions" :shrink="() => void shrink()" :skip="() => emit('skip')" :cancel="cancel" :busy="busy" :ready="ready">
      <LpButton v-if="busy" variant="ghost" @click="cancel">{{ text.cancel }}</LpButton>
      <template v-else>
        <LpButton variant="ghost" :disabled="disabled" @click="emit('skip')">{{ text.skip }}</LpButton>
        <LpButton v-if="supported !== false" :disabled="!ready" @click="shrink">{{ text.shrink }}</LpButton>
      </template>
      </slot>
    </div>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </div>
</template>
