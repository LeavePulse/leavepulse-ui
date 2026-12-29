<script lang="ts">
// The consumer's `class` is merged into the root's own, so the automatic
// pass-through that would add it a second time, unmerged, is off.
export default { inheritAttrs: false }

/** LpQrScanner's parts, for its `ui` prop, `lpConfig({ ui: { qrScanner } })` and `[data-part]` CSS. */
export type QrScannerPart = "root" | "viewport" | "video" | "frame" | "line" | "lock" | "hint" | "controls" | "control" | "state" | "manual"

/** Where the scanner is: what it shows and what it can do next. */
export type QrScannerState = "idle" | "asking" | "scanning" | "detected" | "paused" | "denied" | "no-camera" | "busy" | "unsupported"

/** What a read gives: the text, which reader found it, and the code's corners on the viewfinder (px, element coordinates). */
export interface QrScanResult {
  text: string
  source: "native" | "kit" | "app"
  corners: { x: number; y: number }[]
}

/** What a reader finds in a frame: the text and, when it knows them, the code's corners in the picture's own pixels. */
export interface QrReading {
  text: string
  corners?: { x: number; y: number }[]
}

/** The app's own reader: looks at the frame on screen and answers what it found, or null. */
export type QrReader = (frame: HTMLVideoElement) => QrReading | null | Promise<QrReading | null>

/** The app's own camera: a stream it holds, or a way to get one. */
export type QrCamera = MediaStream | ((facing: "environment" | "user") => MediaStream | Promise<MediaStream>)

/** Wording of the scanner. */
export type QrScannerLabels = {
  /** The viewfinder's accessible name. */
  viewfinder: string
  asking: string
  askingHint: string
  denied: string
  deniedHint: string
  noCamera: string
  noCameraHint: string
  busy: string
  busyHint: string
  unsupported: string
  unsupportedHint: string
  retry: string
  pause: string
  resume: string
  switchCamera: string
  torchOn: string
  torchOff: string
  /** Read aloud when a code is found; `{text}` is its text. */
  found: string
  /** The hint under the frame while scanning. */
  aim: string
}
</script>

<script setup lang="ts">
/*
 * A QR scanner of the kit's own, not the system's: a live viewfinder from the
 * camera (the rear one first), a calm frame with a scan line drawn in the
 * theme's tokens, and, on a read, the frame flying to the code's own corners
 * and holding there while `detect` goes out with the text.
 *
 * Reading uses the browser's BarcodeDetector where it has one with QR, else
 * the kit's own decoder (qrLocate.ts) on a frame scaled down to 480 px, at most
 * every `interval` ms and when the main thread is idle, alternating plain and
 * negative codes, so a frame costs ~10 ms of an idle moment. No network.
 *
 * Both ends can be the app's: `reader` takes a function (other formats, a
 * worker, a native decoder), `camera` a stream it already has or a way to open
 * one. A stream it handed over is left running, one it opened for the scanner
 * is stopped with it.
 *
 * Every way the camera can be missing is its own state with words that say
 * what to do: asking (the browser's prompt is up), denied (how to allow it),
 * no camera, camera busy (another app holds it), unsupported (no camera API,
 * or an insecure page). The `manual` slot is the fallback a person can always
 * use instead: a field to type the code in.
 *
 * Torch shows where the camera track says it can, the switch where there is
 * more than one camera. Reduced motion stills the scan line and lands the lock
 * at once. The camera stops when the scanner unmounts or the tab is hidden.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { prefersReducedMotion } from "../composables/easing"
import { nodeWindow } from "../composables/realm"
import { useResizeObserver } from "../composables/useResizeObserver"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpButton from "./LpButton.vue"
import LpIcon from "./LpIcon.vue"
import { decodeQrImage } from "./qrLocate"
import type { Unchecked } from "./unchecked"

const props = withDefaults(
  defineProps<{
    /** Stop reading (and hold the picture) without letting go of the camera. */
    paused?: boolean
    /** The camera to start with: the rear (`environment`) or the selfie one (`user`). */
    facing?: "environment" | "user"
    /** `auto`: the browser's BarcodeDetector when it reads QR, else the kit's decoder. `kit` always uses the kit's. A function is the app's own reader. */
    reader?: "auto" | "kit" | QrReader
    /** The app's own picture instead of the scanner asking for the camera. */
    camera?: Unchecked<QrCamera>
    /** What is asked of the camera, over the scanner's own wishes (720p, `facing`): a `deviceId`, another size. */
    constraints?: MediaTrackConstraints
    /** The longer side a frame is scaled down to for the kit's reader, in px. More reads smaller codes and costs more. */
    detail?: number
    /** The least time between two reads, in ms. */
    interval?: number
    /** Keep reading after a code: `detect` fires again for a different code, or the same one after `hold`. */
    continuous?: boolean
    /** How long the lock holds on a found code before reading goes on (with `continuous`), in ms. */
    hold?: number
    /** Start the camera on mount (default). False waits for `start()`. */
    autostart?: boolean
    labels?: Partial<QrScannerLabels>
    /** Classes for the parts: root, viewport (the picture's box), video, frame (the corner brackets), line (the scan line), lock (the shape on a found code), hint (the aiming pill over the picture), controls, control (each button), state (the panel of a camera that cannot run), manual (the fallback slot's box). */
    ui?: UiOverrides<QrScannerPart>
  }>(),
  { paused: false, facing: "environment", reader: "auto", camera: undefined, constraints: undefined, detail: 480, interval: 150, continuous: false, hold: 1500, autostart: true },
)

const emit = defineEmits<{
  /** A code was read. */
  (e: "detect", result: QrScanResult): void
  /** The scanner moved to another state (asking, scanning, denied…). */
  (e: "state", state: QrScannerState): void
}>()

defineSlots<{
  /** A way in without the camera: typically an input for the code, shown under the viewfinder and in every state where the camera cannot run. */
  manual?: () => unknown
}>()

const text = useLabels<QrScannerLabels>(
  "qrScanner",
  {
    viewfinder: "QR code scanner",
    asking: "Waiting for the camera",
    askingHint: "Allow camera access in the browser's prompt.",
    denied: "Camera access is blocked",
    deniedHint: "Allow the camera for this site in the browser's site settings (the icon at the left of the address bar), then try again.",
    noCamera: "No camera found",
    noCameraHint: "Connect a camera, or enter the code by hand.",
    busy: "The camera is busy",
    busyHint: "Another app or tab is using it. Close it, then try again.",
    unsupported: "This browser cannot use the camera here",
    unsupportedHint: "Open the page over https in a current browser, or enter the code by hand.",
    retry: "Try again",
    pause: "Pause",
    resume: "Resume",
    switchCamera: "Switch camera",
    torchOn: "Turn the light on",
    torchOff: "Turn the light off",
    found: "Code found: {text}",
    aim: "Point the camera at a QR code",
  },
  () => props.labels,
)

const state = ref<QrScannerState>("idle")
watch(state, (s) => emit("state", s))
const facingNow = ref(props.facing)
watch(() => props.facing, (f) => {
  facingNow.value = f
  if (stream) void start()
})

const root = ref<HTMLElement | null>(null)
const video = ref<HTMLVideoElement | null>(null)
/* The live stream; a ref only for the template (the tracks themselves are not reactive). */
const live = ref(false)
let stream: MediaStream | null = null
/* The app's own stream while it is shown: not the scanner's to stop, also once the prop names another. */
let lent: MediaStream | null = null
watch(() => props.camera, () => stream && void start())
const cameras = ref(0)
const torchable = ref(false)
const torch = ref(false)
const lastText = ref("")
const announce = ref("")

/* ---- The camera ---- */

function stopStream() {
  if (stream !== props.camera && stream !== lent) for (const track of stream?.getTracks() ?? []) track.stop()
  lent = null
  stream = null
  live.value = false
  torch.value = false
  torchable.value = false
  if (video.value) video.value.srcObject = null
}

/** The state a failed getUserMedia means, by the error's name. */
function failure(error: unknown): QrScannerState {
  const name = error instanceof Error || (typeof error === "object" && error && "name" in error) ? String((error as { name: unknown }).name) : ""
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return "denied"
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") return "no-camera"
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "busy"
  return "unsupported"
}

let starting = 0
/** Ask for the camera (again) and start reading. */
async function start() {
  const ticket = ++starting
  const view = root.value ? nodeWindow(root.value) : typeof window === "undefined" ? undefined : window
  const media = view?.navigator.mediaDevices
  stopStream()
  const given = props.camera
  if (!view || (!given && (!media?.getUserMedia || view.isSecureContext === false))) {
    state.value = "unsupported"
    return
  }
  state.value = "asking"
  try {
    const next =
      typeof given === "function"
        ? await given(facingNow.value)
        : (given ??
          (await media!.getUserMedia({
            audio: false,
            video: { facingMode: { ideal: facingNow.value }, width: { ideal: 1280 }, height: { ideal: 720 }, ...props.constraints },
          })))
    if (ticket !== starting) {
      if (next !== given) for (const track of next.getTracks()) track.stop()
      return
    }
    stream = next
    lent = next === given ? next : null
    live.value = true
    const track = next.getVideoTracks()[0]
    const capabilities = track && "getCapabilities" in track ? (track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean }) : {}
    torchable.value = capabilities.torch === true
    if (given) cameras.value = typeof given === "function" ? 2 : 0
    else media
      ?.enumerateDevices?.()
      .then((devices) => (cameras.value = devices.filter((d) => d.kind === "videoinput").length))
      .catch(() => {})
    await nextTick()
    if (video.value) {
      video.value.srcObject = next
      // Not awaited: play() waits for the first frame, and a camera that is slow to send one must not hold the state at "asking".
      void video.value.play().catch(() => {})
    }
    lock.value = null
    state.value = props.paused ? "paused" : "scanning"
    schedule()
  } catch (error) {
    if (ticket === starting) state.value = failure(error)
  }
}

function stop() {
  starting++
  cancel()
  stopStream()
  state.value = "idle"
}

async function setTorch(on: boolean) {
  const track = stream?.getVideoTracks()[0]
  if (!track) return
  try {
    await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] })
    torch.value = on
  } catch {
    torchable.value = false
  }
}

function switchCamera() {
  facingNow.value = facingNow.value === "environment" ? "user" : "environment"
  void start()
}

/* ---- Reading ---- */

type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string; cornerPoints: { x: number; y: number }[] }[]> }
let detector: Detector | null | undefined
watch(() => props.reader, () => (detector = undefined))
async function nativeDetector(): Promise<Detector | null> {
  if (detector !== undefined) return detector
  detector = null
  if (props.reader !== "auto") return null
  const view = root.value ? nodeWindow(root.value) : undefined
  const Ctor = (view as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> } } | undefined)?.BarcodeDetector
  if (!Ctor) return null
  try {
    const formats = (await Ctor.getSupportedFormats?.()) ?? ["qr_code"]
    if (formats.includes("qr_code")) detector = new Ctor({ formats: ["qr_code"] })
  } catch {
    detector = null
  }
  return detector
}

let canvas: HTMLCanvasElement | null = null
let negative = false
/** One read of the current frame: the text and its corners in the video's own pixels. */
async function readFrame(el: HTMLVideoElement): Promise<{ text: string; corners: { x: number; y: number }[]; source: QrScanResult["source"] } | null> {
  if (typeof props.reader === "function") {
    const hit = await props.reader(el)
    return hit && { text: hit.text, corners: hit.corners ?? [], source: "app" }
  }
  const native = await nativeDetector()
  if (native) {
    const [hit] = await native.detect(el)
    return hit ? { text: hit.rawValue, corners: hit.cornerPoints, source: "native" } : null
  }
  const w = el.videoWidth
  const h = el.videoHeight
  if (!w || !h) return null
  const scale = Math.min(1, props.detail / Math.max(w, h))
  const cw = Math.round(w * scale)
  const ch = Math.round(h * scale)
  canvas ??= el.ownerDocument.createElement("canvas")
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw
    canvas.height = ch
  }
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(el, 0, 0, cw, ch)
  negative = !negative
  const found = decodeQrImage(ctx.getImageData(0, 0, cw, ch), { negative: negative ? "only" : "never" })
  return found ? { text: found.text, corners: found.corners.map((p) => ({ x: p.x / scale, y: p.y / scale })), source: "kit" } : null
}

/** Video pixels to the viewport's, as `object-fit: cover` and the selfie mirror place them. */
function toViewport(points: { x: number; y: number }[]): { x: number; y: number }[] {
  const el = video.value
  if (!el) return points
  const ew = el.clientWidth
  const eh = el.clientHeight
  const s = Math.max(ew / el.videoWidth, eh / el.videoHeight)
  const ox = (ew - el.videoWidth * s) / 2
  const oy = (eh - el.videoHeight * s) / 2
  return points.map((p) => {
    const x = p.x * s + ox
    return { x: mirrored.value ? ew - x : x, y: p.y * s + oy }
  })
}

let timer: ReturnType<typeof setTimeout> | undefined
let idle: number | undefined
let resumeAt = 0
function cancel() {
  if (timer !== undefined) clearTimeout(timer)
  const view = root.value ? nodeWindow(root.value) : undefined
  if (idle !== undefined) view?.cancelIdleCallback?.(idle)
  timer = idle = undefined
}
/** The next read: after `interval`, in an idle moment (or at the latest one more interval on). */
function schedule() {
  cancel()
  if (state.value !== "scanning" && !(state.value === "detected" && props.continuous)) return
  timer = setTimeout(() => {
    timer = undefined
    const view = root.value ? nodeWindow(root.value) : undefined
    if (view?.requestIdleCallback) idle = view.requestIdleCallback(() => void tick(), { timeout: props.interval })
    else void tick()
  }, props.interval)
}

let reading = false
async function tick() {
  idle = undefined
  const el = video.value
  if (!el || reading || el.readyState < 2) return schedule()
  if (state.value === "detected" && Date.now() < resumeAt) return schedule()
  reading = true
  try {
    const hit = await readFrame(el)
    if (hit && (state.value === "scanning" || state.value === "detected")) {
      const again = hit.text === lastText.value && state.value === "detected"
      if (!again) found(hit)
    } else if (state.value === "detected" && props.continuous && Date.now() >= resumeAt) {
      state.value = "scanning"
      lock.value = null
    }
  } catch {
    // A frame that cannot be read (the stream ended mid-draw) is skipped.
  } finally {
    reading = false
  }
  if (state.value === "scanning" || (state.value === "detected" && props.continuous)) schedule()
}

function found(hit: { text: string; corners: { x: number; y: number }[]; source: QrScanResult["source"] }) {
  const corners = toViewport(hit.corners)
  lastText.value = hit.text
  resumeAt = Date.now() + props.hold
  state.value = "detected"
  announce.value = text.value.found.replace("{text}", hit.text)
  // A reader that does not say where the code is leaves the frame as it stands.
  if (corners.length) flyLock(corners)
  emit("detect", { text: hit.text, source: hit.source, corners })
}

/** Leave a found code and read again. */
function resume() {
  lock.value = null
  lastText.value = ""
  if (!stream) return void start()
  state.value = props.paused ? "paused" : "scanning"
  void video.value?.play().catch(() => {})
  schedule()
}

/** Pause from the viewfinder's own button: reading stops and the picture holds. */
function pauseNow() {
  cancel()
  video.value?.pause()
  state.value = "paused"
}

watch(
  () => props.paused,
  (paused) => {
    if (!stream) return
    if (paused) pauseNow()
    else resume()
  },
)

/* ---- The frame and the lock ---- */

const viewport = ref<HTMLElement | null>(null)
const box = ref({ w: 0, h: 0 })
useResizeObserver(viewport, () => {
  const el = viewport.value
  if (el) box.value = { w: el.clientWidth, h: el.clientHeight }
}, { immediate: true })
const mirrored = computed(() => facingNow.value === "user")

/** The aiming square: 62 % of the shorter side, centred. */
const aim = computed(() => {
  const side = Math.min(box.value.w, box.value.h) * 0.62
  const x = (box.value.w - side) / 2
  const y = (box.value.h - side) / 2
  return { x, y, side }
})
/** The four brackets as one path, each arm a fifth of the side. */
const brackets = computed(() => {
  const { x, y, side } = aim.value
  const arm = side / 5
  const r = Math.min(10, arm / 2)
  const corner = (cx: number, cy: number, sx: number, sy: number) =>
    `M${cx} ${cy + sy * arm}V${cy + sy * r}Q${cx} ${cy} ${cx + sx * r} ${cy}H${cx + sx * arm}`
  return [corner(x, y, 1, 1), corner(x + side, y, -1, 1), corner(x + side, y + side, -1, -1), corner(x, y + side, 1, -1)].join("")
})

const lock = ref<{ x: number; y: number }[] | null>(null)
const lockPoints = computed(() => lock.value?.map((p) => `${p.x},${p.y}`).join(" ") ?? "")
let flight = 0
/** Fly the lock from the aiming square to the code's corners (at once under reduced motion). */
function flyLock(target: { x: number; y: number }[]) {
  const { x, y, side } = aim.value
  const from = [{ x, y }, { x: x + side, y }, { x: x + side, y: y + side }, { x, y: y + side }]
  const view = root.value ? nodeWindow(root.value) : undefined
  const id = ++flight
  if (!view || prefersReducedMotion(view)) {
    lock.value = target
    return
  }
  const t0 = view.performance.now()
  const duration = 420
  // Ease out with a small overshoot, then settle: the frame snaps onto the code.
  const ease = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2
  const step = (now: number) => {
    if (id !== flight) return
    const t = Math.min(1, (now - t0) / duration)
    const k = ease(t)
    lock.value = from.map((p, i) => ({ x: p.x + ((target[i] ?? target[0]!).x - p.x) * k, y: p.y + ((target[i] ?? target[0]!).y - p.y) * k }))
    if (t < 1) view.requestAnimationFrame(step)
  }
  view.requestAnimationFrame(step)
}

/* ---- Life ---- */

const stopped = computed(() => ["denied", "no-camera", "busy", "unsupported"].includes(state.value))
const problem = computed(() => {
  const t = text.value
  switch (state.value) {
    case "denied": return { icon: "lucide:camera-off", title: t.denied, hint: t.deniedHint, retry: true }
    case "no-camera": return { icon: "lucide:video-off", title: t.noCamera, hint: t.noCameraHint, retry: true }
    case "busy": return { icon: "lucide:circle-slash", title: t.busy, hint: t.busyHint, retry: true }
    case "unsupported": return { icon: "lucide:monitor-x", title: t.unsupported, hint: t.unsupportedHint, retry: false }
    default: return null
  }
})

function onVisibility() {
  const doc = root.value?.ownerDocument
  if (!doc) return
  if (doc.hidden) {
    if (stream) {
      cancel()
      stopStream()
      state.value = "idle"
      wasRunning = true
    }
  } else if (wasRunning) {
    wasRunning = false
    void start()
  }
}
let wasRunning = false

onMounted(() => {
  root.value?.ownerDocument.addEventListener("visibilitychange", onVisibility)
  if (props.autostart) void start()
})
onBeforeUnmount(() => {
  root.value?.ownerDocument.removeEventListener("visibilitychange", onVisibility)
  flight++
  starting++
  cancel()
  stopStream()
})

defineExpose({ start, stop, resume, state })

const ui = useUi<QrScannerPart>(
  "qrScanner",
  () => ({
    root: "flex w-full max-w-sm flex-col gap-3",
    viewport: "relative aspect-square w-full overflow-hidden rounded-card bg-surface-inset text-ink",
    video: "absolute inset-0 size-full object-cover transition-opacity duration-medium motion-reduce:transition-none",
    frame: "fill-none stroke-white/90 [stroke-linecap:round] [stroke-width:3.5] drop-shadow-[0_1px_2px_rgb(0_0_0/0.45)] transition-opacity duration-medium",
    line: "lp-qr-scan-line pointer-events-none absolute h-0.5 rounded-full bg-[linear-gradient(90deg,transparent,var(--color-brand),transparent)] shadow-[0_0_12px_var(--color-brand)]",
    lock: "fill-[color-mix(in_oklab,var(--color-action)_22%,transparent)] stroke-(--color-action) [stroke-linejoin:round] [stroke-width:3]",
    hint: "pointer-events-none absolute inset-x-0 top-3 mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-full border border-line bg-surface-raised/90 px-3 py-1 text-center text-xs font-medium text-ink shadow-sm backdrop-blur-sm",
    controls: "pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 p-3",
    control: "pointer-events-auto border border-line bg-surface-raised/90 text-ink shadow-sm backdrop-blur-sm hover:bg-surface-raised",
    state: "absolute inset-0 grid place-content-center justify-items-center gap-2 p-6 text-center",
    manual: "flex flex-col gap-2",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="root" :class="rootClass" data-lp-qr-scanner :data-state="state" data-part="root" v-bind="rest">
    <div ref="viewport" :class="ui.viewport" role="group" :aria-label="text.viewfinder" data-part="viewport">
      <video
        ref="video"
        :class="[ui.video, live && !stopped ? 'opacity-100' : 'opacity-0', mirrored ? '-scale-x-100' : '']"
        playsinline
        muted
        autoplay
        aria-hidden="true"
        data-part="video"
      />
      <template v-if="!stopped && state !== 'idle'">
        <svg class="pointer-events-none absolute inset-0 size-full" :viewBox="`0 0 ${box.w || 1} ${box.h || 1}`" aria-hidden="true">
          <path :d="brackets" :class="[ui.frame, lock ? 'opacity-0' : 'opacity-100']" data-part="frame" />
          <polygon v-if="lock" :points="lockPoints" :class="ui.lock" data-part="lock" />
        </svg>
        <span
          v-if="state === 'scanning'"
          :class="ui.line"
          :style="{ left: `${aim.x + aim.side * 0.08}px`, width: `${aim.side * 0.84}px`, top: `${aim.y}px`, '--lp-scan-span': `${aim.side}px` }"
          aria-hidden="true"
          data-part="line"
          data-lp-progress
        />
        <p v-if="state === 'scanning'" :class="ui.hint" data-part="hint">{{ text.aim }}</p>
        <div v-if="state === 'asking'" :class="ui.state" data-part="state">
          <LpIcon name="lucide:camera" :size="28" class="text-muted" />
          <p class="text-sm font-medium">{{ text.asking }}</p>
          <p class="max-w-64 text-xs text-muted">{{ text.askingHint }}</p>
        </div>
        <div v-if="live && (state === 'scanning' || state === 'paused' || state === 'detected')" :class="ui.controls" data-part="controls">
          <LpButton
            v-if="cameras > 1"
            size="sm"
            variant="ghost"
            icon="lucide:switch-camera"
            :class="ui.control"
            :aria-label="text.switchCamera"
            :title="text.switchCamera"
            data-part="control"
            @click="switchCamera"
          />
          <LpButton
            v-if="torchable"
            size="sm"
            variant="ghost"
            :icon="torch ? 'lucide:flashlight-off' : 'lucide:flashlight'"
            :class="ui.control"
            :aria-label="torch ? text.torchOff : text.torchOn"
            :aria-pressed="torch"
            data-part="control"
            @click="setTorch(!torch)"
          />
          <LpButton
            size="sm"
            variant="ghost"
            :icon="state === 'scanning' ? 'lucide:pause' : 'lucide:play'"
            :class="ui.control"
            :aria-label="state === 'scanning' ? text.pause : text.resume"
            :title="state === 'scanning' ? text.pause : text.resume"
            data-part="control"
            data-control="pause"
            @click="state === 'scanning' ? pauseNow() : resume()"
          />
        </div>
      </template>
      <div v-if="problem" :class="ui.state" role="alert" data-part="state">
        <LpIcon :name="problem.icon" :size="28" class="text-muted" />
        <p class="text-sm font-medium">{{ problem.title }}</p>
        <p class="max-w-72 text-xs text-muted">{{ problem.hint }}</p>
        <LpButton v-if="problem.retry" size="sm" variant="soft" icon="lucide:rotate-ccw" class="mt-1" @click="start()">{{ text.retry }}</LpButton>
      </div>
      <span class="sr-only" aria-live="polite">{{ announce }}</span>
    </div>
    <div v-if="$slots.manual" :class="ui.manual" data-part="manual"><slot name="manual" /></div>
  </div>
</template>
